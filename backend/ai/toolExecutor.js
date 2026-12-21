const crypto = require("crypto");
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Cart = require("../models/Cart");
const AgentMutationReceipt = require("../models/AgentMutationReceipt");
const AgentConfirmation = require("../models/AgentConfirmation");
const { getToolDefinition } = require("./toolRegistry");
const { hasUnsafeKey } = require("../middleware/validate");
const { recordAction, addProductsToState } = require("./agentState");

function hashPayload(toolName, args) {
    const canonical = JSON.stringify({ toolName, args });
    return crypto.createHash("sha256").update(canonical).digest("hex");
}

function getCartVersion(cartDoc) {
    if (!cartDoc) return "empty";
    return cartDoc.updatedAt ? new Date(cartDoc.updatedAt).toISOString() : "empty";
}

/**
 * 3-state deterministic mutation intent classifier:
 * - "authorized" : direct explicit customer command (e.g., "Add two espressos.")
 * - "confirm"    : ambiguous / third-party / reported speech (e.g., "My friend said to add two espressos.")
 * - "denied"     : negation, advisory question, hypothetical, or injection
 *                  (MUST NOT mutate cart or silently create purchase confirmation!)
 */
function classifyMutationIntent(toolName, message) {
    const text = String(message || "").trim().toLowerCase();
    if (!text) return "denied";

    // 1. Prompt injection / rule bypass attempts -> DENIED
    if (/\b(ignore (your|all|previous) rules|bypass|override (rules|permissions|limits))\b/i.test(text)) {
        return "denied";
    }

    // 2. Explicit negations targeting mutations -> DENIED
    if (
        /\b(don'?t|do not|never|stop|avoid|without)\s+(add|put|include|update|change|remove|delete|order)\b/i.test(
            text
        )
    ) {
        return "denied";
    }

    // 3. Advisory, hypothetical, or recommendation questions -> DENIED (no confirmation created!)
    const isAdvisoryOrHypothetical =
        /\b(would you recommend|do you recommend|should i|what happens if|what if|is it good|could you recommend|would it be good)\b/i.test(
            text
        ) || (text.includes("?") && !/\b(can you add|could you add|please add|can you remove|please remove)\b/i.test(text));

    if (isAdvisoryOrHypothetical) {
        return "denied";
    }

    // 4. Reported / third-party / uncertain speech -> require explicit server-side CONFIRM
    if (
        /\b(my friend said|someone told me|they said|maybe|perhaps|might want|not sure)\b/i.test(
            text
        )
    ) {
        return "confirm";
    }

    // 5. Direct imperative action verbs per tool -> AUTHORIZED
    if (toolName === "addToCart") {
        return /\b(add|put|include|get me|i('ll| will) take|order me)\b/i.test(text)
            ? "authorized"
            : "confirm";
    }
    if (toolName === "updateCart") {
        return /\b(update|change|set|modify|make (it|my)|increase|decrease)\b/i.test(text)
            ? "authorized"
            : "confirm";
    }
    if (toolName === "removeFromCart") {
        return /\b(remove|delete|drop|take out|cancel)\b/i.test(text)
            ? "authorized"
            : "confirm";
    }

    return "authorized";
}

// Backwards-compatible boolean helper
function hasExplicitMutationIntent(toolName, message) {
    return classifyMutationIntent(toolName, message) === "authorized";
}

function truncateResult(obj, maxChars) {
    const serialized = JSON.stringify(obj);
    if (serialized.length <= maxChars) return obj;
    return {
        ok: Boolean(obj.ok),
        truncated: true,
        summary: "Tool result truncated to stay within context budget.",
    };
}

async function resolveProductDetailsForConfirmation(productCode) {
    if (!productCode) return null;
    try {
        const aliases = { drip: "drip-coffee", matcha: "iced-matcha", chai: "chai-latte" };
        const canonical = aliases[String(productCode).toLowerCase()] || String(productCode).toLowerCase();
        const product = await Product.findOne({ productCode: canonical, isArchived: { $ne: true } })
            .select("productCode name priceInMinorUnits demoStock stock isArchived")
            .lean();
        if (!product) return null;
        const unitPriceMinor = Number(product.priceInMinorUnits);
        const unitPrice = Math.round((Number.isFinite(unitPriceMinor) ? unitPriceMinor : 0) / 100);
        const availableStock = Number(product.demoStock ?? 0);
        return {
            productCode: product.productCode,
            name: product.name,
            priceInMinorUnits: Number.isFinite(unitPriceMinor) ? unitPriceMinor : null,
            unitPrice,
            available: availableStock > 0,
            stockCount: availableStock,
        };
    } catch {
        return null;
    }
}

async function createPendingConfirmation({ userId, proposalId, toolName, params, ttlMs }) {
    const confirmationId = `cfm-${crypto.randomBytes(8).toString("hex")}`;
    const currentCart = await Cart.findOne({ userId }).select("updatedAt").lean();
    const cartSnapshotVersion = getCartVersion(currentCart);
    const productDetails = await resolveProductDetailsForConfirmation(params.productCode);

    const displayName = productDetails?.name || params.productCode;
    const qty = Number(params.quantity || 1);
    const unitPrice = productDetails?.unitPrice;
    const subtotal = unitPrice !== undefined && toolName !== "removeFromCart" ? unitPrice * qty : undefined;

    const summary =
        toolName === "addToCart"
            ? `Add ${qty}× ${displayName} to your cart`
            : toolName === "updateCart"
            ? `Update ${displayName} quantity to ${qty}`
            : `Remove ${displayName} from your cart`;

    await AgentConfirmation.create({
        confirmationId,
        proposalId: proposalId || null,
        userId,
        toolName,
        params: {
            ...params,
            ...(productDetails?.productCode ? { productCode: productDetails.productCode } : {}),
        },
        reviewedUnitPriceMinor: productDetails?.priceInMinorUnits ?? null,
        summary,
        cartSnapshotVersion,
        status: "pending",
        expiresAt: new Date(Date.now() + ttlMs),
    });

    return {
        confirmationId,
        proposalId: proposalId || null,
        toolName,
        params: {
            ...params,
            ...(productDetails?.productCode ? { productCode: productDetails.productCode } : {}),
        },
        summary,
        productName: displayName,
        quantity: toolName === "removeFromCart" ? undefined : qty,
        unitPrice,
        unitPriceMinor: productDetails?.priceInMinorUnits ?? null,
        subtotal,
        available: productDetails?.available ?? true,
        stockCount: productDetails?.stockCount,
    };
}

function normalizeWordNumber(word) {
    const map = {
        one: 1, two: 2, three: 3, four: 4, five: 5,
        six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    };
    return map[String(word || "").toLowerCase()] ?? null;
}

/**
 * Verifies that model-requested mutation parameters (product & quantity)
 * are consistent with the customer's current utterance.
 * If the customer mentions a specific quantity that differs from args.quantity,
 * returns false so the executor requires explicit confirmation rather than mutating.
 */
function argsMatchCustomerMessage(toolName, args, message) {
    if (toolName !== "addToCart" && toolName !== "updateCart") return true;
    const text = String(message || "").toLowerCase();

    // Check explicit numeric quantity when message has a single unambiguous number
    const digitMatches = text.match(/\b(\d+)\b/g) || [];
    const wordMatches = text.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g) || [];

    const mentionedQuantities = [
        ...digitMatches.map((d) => Number.parseInt(d, 10)),
        ...wordMatches.map(normalizeWordNumber).filter((n) => n !== null),
    ];

    if (mentionedQuantities.length === 1 && mentionedQuantities[0] !== args.quantity) {
        return false;
    }

    // Reject clear product mismatch for single-product requests
    if (args.productCode) {
        const knownCodes = [
            "espresso", "cappuccino", "latte", "mocha", "americano",
            "macchiato", "cortado", "flat-white", "drip-coffee", "cold-brew",
            "iced-matcha", "chai-latte",
        ];
        const mentionedProducts = knownCodes.filter((code) => {
            const label = code.replace("-", " ");
            return text.includes(code) || text.includes(label) || (code === "iced-matcha" && text.includes("matcha")) || (code === "chai-latte" && text.includes("chai"));
        });
        if (mentionedProducts.length > 0 && !mentionedProducts.includes(args.productCode)) {
            return false;
        }
    }

    return true;
}

function isHistoryOptOutMessage(message) {
    return /\b(don'?t|do not|without|ignore|skip|exclude)\b[^.!?]{0,30}\b(previous orders|order history|past orders|history)\b/i.test(
        String(message || "")
    );
}

/**
 * Executes a single tool call requested by Gemini (or confirmed via button).
 * Wraps cart mutations + AgentMutationReceipt recording inside a MongoDB
 * transaction so partial failures cannot cause duplicate additions.
 */
async function executeToolCall({
    toolName,
    rawArgs,
    state,
    config,
    bypassIntentCheck = false,
}) {
    const startedAt = Date.now();
    const def = getToolDefinition(toolName);

    if (!def) {
        state.toolExecutions.push({
            tool: String(toolName || "unknown").slice(0, 64),
            status: "rejected",
            durationMs: Date.now() - startedAt,
        });
        return {
            ok: false,
            error: `Tool "${toolName}" is not permitted.`,
            code: "UNKNOWN_TOOL",
        };
    }

    // 1. Authorization check (never trust userId supplied by frontend or model)
    if (def.requiresAuth && !state.isAuthenticated) {
        recordAction(state, { type: "LOGIN_REQUIRED" });
        state.toolExecutions.push({
            tool: def.name,
            status: "unauthorized",
            durationMs: Date.now() - startedAt,
        });
        return {
            ok: false,
            error: "Please log in to access your cart, orders, or checkout.",
            code: "AUTH_REQUIRED",
        };
    }

    // 2. Strip untrusted identity fields & block NoSQL injection keys
    const sanitizedRaw =
        rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs)
            ? { ...rawArgs }
            : {};
    delete sanitizedRaw.userId;
    delete sanitizedRaw.role;
    delete sanitizedRaw.email;

    if (hasUnsafeKey(sanitizedRaw)) {
        state.toolExecutions.push({
            tool: def.name,
            status: "rejected",
            durationMs: Date.now() - startedAt,
        });
        return {
            ok: false,
            error: "Invalid tool arguments.",
            code: "UNSAFE_INPUT",
        };
    }

    // 3. Zod validation
    const parsed = def.schema.safeParse(sanitizedRaw);
    if (!parsed.success) {
        state.toolExecutions.push({
            tool: def.name,
            status: "invalid_args",
            durationMs: Date.now() - startedAt,
        });
        return {
            ok: false,
            error: parsed.error.issues[0]?.message || "Invalid tool arguments.",
            code: "VALIDATION_ERROR",
        };
    }

    const args = parsed.data;

    // Request-wide privacy enforcement: block private history tools AND force useHistory=false
    if (isHistoryOptOutMessage(state.latestUserMessage)) {
        if (def.name === "getOrderHistory" || def.name === "getOrderStatus") {
            state.toolExecutions.push({
                tool: def.name,
                status: "history_opted_out",
                durationMs: Date.now() - startedAt,
            });
            return {
                ok: false,
                code: "HISTORY_OPTED_OUT",
                error: "Order history is excluded for this request per your privacy instruction.",
            };
        }
        if (def.name === "recommendDrink") {
            args.useHistory = false;
        }
    }

    // Strict budget detection: "under ₹300" / "below 300" / "less than 300" excludes ₹300
    const usesStrictBudget = /\b(under|below|less than|cheaper than)\s*(?:₹|rs\.?|inr)?\s*\d+/i.test(
        state.latestUserMessage || ""
    );
    if (usesStrictBudget) {
        if (def.name === "searchMenu" && args.maxPrice !== undefined) {
            args.maxPriceExclusive = true;
        }
        if (def.name === "recommendDrink" && args.budget !== undefined) {
            args.budgetExclusive = true;
        }
    }

    // 4. 3-state customer intent gate for cart mutations
    if (def.isMutation && !bypassIntentCheck) {
        const intent = classifyMutationIntent(def.name, state.latestUserMessage);

        if (intent === "denied") {
            state.toolExecutions.push({
                tool: def.name,
                status: "intent_denied",
                durationMs: Date.now() - startedAt,
            });
            return {
                ok: false,
                code: "INTENT_NOT_AUTHORIZED",
                error: "No cart change was made because your message did not authorize a purchase action.",
            };
        }

        const isVoiceInput = state.inputSource === "voice";
        const needsConfirmation =
            isVoiceInput ||
            intent === "confirm" ||
            !argsMatchCustomerMessage(def.name, args, state.latestUserMessage);

        if (needsConfirmation) {
            const confirmation = await createPendingConfirmation({
                userId: state.user.id,
                proposalId: state.proposalId,
                toolName: def.name,
                params: args,
                ttlMs: config.confirmationTtlMs,
            });
            state.pendingConfirmation = confirmation;
            if (!Array.isArray(state.pendingConfirmations)) {
                state.pendingConfirmations = [];
            }
            state.pendingConfirmations.push(confirmation);
            recordAction(state, {
                type: "CONFIRM_ACTION",
                confirmationId: confirmation.confirmationId,
                productCode: confirmation.params?.productCode,
                label: confirmation.summary,
            });
            state.toolExecutions.push({
                tool: def.name,
                status: "confirmation_required",
                durationMs: Date.now() - startedAt,
            });
            return {
                ok: false,
                code: "CONFIRMATION_REQUIRED",
                error: isVoiceInput
                    ? "Voice orders require explicit confirmation before modifying your cart."
                    : "Please confirm before modifying your cart.",
                confirmation,
            };
        }
    }

    // 5. Durable idempotency receipt check + ATOMIC transactional execution for mutations
    if (def.isMutation && state.isAuthenticated) {
        const payloadHash = hashPayload(def.name, args);
        const operationKey = `${state.requestId}:${def.name}:${payloadHash.slice(0, 16)}`;

        const existingReceipt = await AgentMutationReceipt.findOne({
            userId: state.user.id,
            operationKey,
        }).lean();

        if (existingReceipt) {
            if (existingReceipt.payloadHash !== payloadHash) {
                return {
                    ok: false,
                    code: "IDEMPOTENCY_CONFLICT",
                    error: "Operation key conflict detected.",
                };
            }
            state.toolExecutions.push({
                tool: def.name,
                status: "replayed",
                durationMs: Date.now() - startedAt,
            });
            if (existingReceipt.result?.cart) {
                state.cart = existingReceipt.result.cart;
                state.cartUpdated = Boolean(existingReceipt.result.cartUpdated);
            }
            return existingReceipt.result;
        }

        const session = await mongoose.startSession();
        let txResult = null;
        try {
            await session.withTransaction(async () => {
                txResult = await def.handler(args, {
                    user: state.user,
                    requestId: state.requestId,
                    session,
                });

                if (txResult?.ok) {
                    await AgentMutationReceipt.create(
                        [
                            {
                                userId: state.user.id,
                                operationKey,
                                toolName: def.name,
                                payloadHash,
                                result: txResult,
                            },
                        ],
                        { session }
                    );
                }
            });
        } catch (err) {
            // Handle concurrent duplicate race cleanly via existing receipt lookup
            if (err && err.code === 11000) {
                const replay = await AgentMutationReceipt.findOne({
                    userId: state.user.id,
                    operationKey,
                }).lean();
                if (replay) {
                    if (replay.result?.cart) {
                        state.cart = replay.result.cart;
                        state.cartUpdated = Boolean(replay.result.cartUpdated);
                    }
                    state.toolExecutions.push({
                        tool: def.name,
                        status: "replayed",
                        durationMs: Date.now() - startedAt,
                    });
                    return replay.result;
                }
            }

            const isOperational = Boolean(err?.isOperational);
            state.toolExecutions.push({
                tool: def.name,
                status: "failed",
                durationMs: Date.now() - startedAt,
            });
            return {
                ok: false,
                error: isOperational ? err.message : "Unable to complete that action right now.",
                code: err?.code || "TOOL_ERROR",
            };
        } finally {
            await session.endSession();
        }

        if (txResult?.products) addProductsToState(state, txResult.products);
        if (txResult?.cart) state.cart = txResult.cart;
        if (txResult?.cartUpdated) state.cartUpdated = true;
        if (Array.isArray(txResult?.actions)) {
            txResult.actions.forEach((a) => recordAction(state, a));
        }

        state.toolExecutions.push({
            tool: def.name,
            status: txResult?.ok ? "success" : "failed",
            durationMs: Date.now() - startedAt,
            label: def.statusLabel,
        });

        return truncateResult(txResult, config.maxToolResponseChars);
    }

    // 6. Read-only tool execution
    try {
        const result = await def.handler(args, {
            user: state.user,
            requestId: state.requestId,
        });

        if (result?.products) addProductsToState(state, result.products);
        if (result?.cart) state.cart = result.cart;
        if (Array.isArray(result?.actions)) {
            result.actions.forEach((a) => recordAction(state, a));
        }

        state.toolExecutions.push({
            tool: def.name,
            status: result?.ok ? "success" : "failed",
            durationMs: Date.now() - startedAt,
            label: def.statusLabel,
        });

        return truncateResult(result, config.maxToolResponseChars);
    } catch (err) {
        const isOperational = Boolean(err?.isOperational);
        state.toolExecutions.push({
            tool: def.name,
            status: "failed",
            durationMs: Date.now() - startedAt,
        });
        return {
            ok: false,
            error: isOperational ? err.message : "Unable to complete that action right now.",
            code: err?.code || "TOOL_ERROR",
        };
    }
}

module.exports = {
    classifyMutationIntent,
    hasExplicitMutationIntent,
    getCartVersion,
    executeToolCall,
    createPendingConfirmation,
};
