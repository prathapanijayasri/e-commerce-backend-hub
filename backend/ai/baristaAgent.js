const Product = require("../models/Product");
const Cart = require("../models/Cart");
const AgentConfirmation = require("../models/AgentConfirmation");
const { getAgentConfig } = require("./agentConfig");
const { buildSystemPrompt } = require("./systemPrompt");
const { getFunctionDeclarationsForUser } = require("./toolRegistry");
const { executeToolCall, getCartVersion } = require("./toolExecutor");
const { sendAgentTurn } = require("./geminiClient");
const { formatAgentResponse } = require("./responseFormatter");
const {
    createAgentState,
    acquireConcurrencySlot,
    releaseConcurrencySlot,
    logAgentSummary,
} = require("./agentState");

/**
 * Converts client chat messages into official @google/genai Content objects,
 * ensuring the conversation starts with a "user" message.
 */
function buildInitialContents(messages) {
    const firstUserIndex = messages.findIndex((m) => m.role === "user");
    if (firstUserIndex === -1) return null;

    return messages.slice(firstUserIndex).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
    }));
}

function buildRecoveryMessage(state) {
    if (state.cartUpdated && state.cart) {
        return `Your cart has been updated (${state.cart.itemCount} item(s), total ₹${state.cart.total}).`;
    }
    if (state.products.length > 0) {
        const asksAllergens = /\ballergen|allergies|ingredient|dietary/i.test(
            state.latestUserMessage || ""
        );
        const descriptions = state.products.slice(0, 4).map((p) => {
            if (asksAllergens) {
                const allergenText = p.allergens && p.allergens !== "unknown"
                    ? `allergens: ${p.allergens}`
                    : "allergens: unknown — please ask café staff";
                return `${p.name} (₹${p.price}; ${allergenText})`;
            }
            return `${p.name} (₹${p.price})`;
        });
        return `Here are some matching options from our menu: ${descriptions.join(", ")}.`;
    }
    if (state.pendingConfirmations && state.pendingConfirmations.length > 1) {
        const lines = state.pendingConfirmations.map((c) => c.summary);
        return `Please confirm these actions: ${lines.join("; ")}?`;
    }
    if (state.pendingConfirmation) {
        return `Please confirm: ${state.pendingConfirmation.summary}?`;
    }
    return "Sorry, I'm having trouble completing that response right now. Please try again in a moment!";
}

/**
 * Revalidates a pending confirmation against live MongoDB Product state
 * (existence, archive status, demoStock, and authoritative unit price).
 */
async function prevalidateConfirmation(confirmation) {
    const code = confirmation?.params?.productCode;
    if (!code || confirmation.toolName === "removeFromCart") {
        return { ok: true };
    }
    const product = await Product.findOne({ productCode: code, isArchived: { $ne: true } })
        .select("productCode name priceInMinorUnits demoStock")
        .lean();

    if (!product) {
        return {
            ok: false,
            code: "PRODUCT_UNAVAILABLE",
            error: `${code} is no longer available.`,
        };
    }

    const qty = Number(confirmation.params.quantity || 1);
    const availableStock = Number(product.demoStock ?? 0);
    if (availableStock < qty) {
        return {
            ok: false,
            code: "INSUFFICIENT_STOCK",
            error: `${product.name} has only ${availableStock} left in stock (requested ${qty}).`,
        };
    }

    if (
        typeof confirmation.reviewedUnitPriceMinor === "number" &&
        product.priceInMinorUnits !== confirmation.reviewedUnitPriceMinor
    ) {
        const previousPrice = Math.round(confirmation.reviewedUnitPriceMinor / 100);
        const currentPrice = Math.round(product.priceInMinorUnits / 100);
        return {
            ok: false,
            code: "PRICE_CHANGED",
            priceChange: {
                productCode: product.productCode,
                productName: product.name,
                previousPrice,
                currentPrice,
                previousPriceMinor: confirmation.reviewedUnitPriceMinor,
                currentPriceMinor: product.priceInMinorUnits,
            },
            error: `Price changed for ${product.name}: was ₹${previousPrice}, now ₹${currentPrice}.`,
        };
    }

    return { ok: true };
}

/**
 * Executes a single-use server-side confirmation explicitly clicked by the user.
 */
async function executeConfirmedAction({ confirmationId, user, requestId, configOverrides = {} }) {
    const config = getAgentConfig(configOverrides);
    const state = createAgentState({
        requestId,
        user,
        messages: [{ role: "user", content: "Confirmed action" }],
        config,
    });

    if (!state.isAuthenticated) {
        return {
            statusCode: 401,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "AUTH_REQUIRED",
                message: "Please log in to confirm cart actions.",
            }),
        };
    }

    // Load pending confirmation first so we can revalidate price/stock before consuming
    const pending = await AgentConfirmation.findOne({
        confirmationId,
        userId: user.id,
        status: "pending",
        expiresAt: { $gt: new Date() },
    }).lean();

    if (!pending) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "CONFIRMATION_INVALID",
                message: "That confirmation has expired or was already used.",
            }),
        };
    }

    // Reject stale confirmations if the user's cart changed since creation
    if (pending.cartSnapshotVersion) {
        const currentCart = await Cart.findOne({ userId: user.id }).select("updatedAt").lean();
        const currentVersion = getCartVersion(currentCart);
        if (currentVersion !== pending.cartSnapshotVersion) {
            return {
                statusCode: 409,
                body: formatAgentResponse({
                    state,
                    success: false,
                    status: "failed",
                    code: "CONFIRMATION_STALE",
                    message: "Your cart changed since that confirmation was created. Please send the request again.",
                }),
            };
        }
    }

    const check = await prevalidateConfirmation(pending);
    if (!check.ok) {
        if (check.code === "PRICE_CHANGED") {
            await AgentConfirmation.updateOne(
                { confirmationId, userId: user.id, status: "pending" },
                { $set: { status: "cancelled" } }
            );
            return {
                statusCode: 409,
                body: formatAgentResponse({
                    state,
                    success: false,
                    status: "failed",
                    code: "PRICE_CHANGED",
                    priceChanges: [check.priceChange],
                    message: `${check.error} Please review and submit a fresh confirmation.`,
                }),
            };
        }
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: check.code,
                message: check.error,
            }),
        };
    }

    // Atomic single-use claim bound to userId and non-expired status
    const confirmation = await AgentConfirmation.findOneAndUpdate(
        {
            confirmationId,
            userId: user.id,
            status: "pending",
            expiresAt: { $gt: new Date() },
        },
        { $set: { status: "consumed" } },
        { returnDocument: "after" }
    ).lean();

    if (!confirmation) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "CONFIRMATION_INVALID",
                message: "That confirmation has expired or was already used.",
            }),
        };
    }

    const result = await executeToolCall({
        toolName: confirmation.toolName,
        rawArgs: confirmation.params,
        state,
        config,
        bypassIntentCheck: true,
    });

    const msg = result.ok
        ? `Done! ${confirmation.summary}.`
        : result.error || "Unable to complete that confirmed action.";

    logAgentSummary(state, { status: result.ok ? "complete" : "error", logLevel: config.logLevel });

    return {
        statusCode: result.ok ? 200 : 400,
        body: formatAgentResponse({
            state,
            success: Boolean(result.ok),
            status: result.ok ? "complete" : "failed",
            message: msg,
        }),
    };
}

/**
 * Executes a single server-bound reviewed proposal batch.
 * Enforces:
 * - No duplicate confirmationIds in the request.
 * - Same authenticated customer & same non-null proposalId.
 * - Exact membership matching all pending confirmations for that proposalId.
 * - Valid cart snapshot & non-expired pending status.
 * - Full prevalidation of live prices, availability, and stock BEFORE any mutation.
 * Each item is then atomically claimed and executed in its own MongoDB transaction.
 */
async function executeConfirmedBatch({ confirmationIds, user, requestId, configOverrides = {} }) {
    const config = getAgentConfig(configOverrides);
    const state = createAgentState({
        requestId,
        user,
        messages: [{ role: "user", content: "Confirmed batch action" }],
        config,
        inputSource: "voice",
    });

    if (!state.isAuthenticated) {
        return {
            statusCode: 401,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "AUTH_REQUIRED",
                message: "Please log in to confirm cart actions.",
            }),
        };
    }

    const uniqueIds = [...new Set(confirmationIds)];
    if (uniqueIds.length !== confirmationIds.length) {
        return {
            statusCode: 400,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "DUPLICATE_CONFIRMATION_IDS",
                message: "Duplicate confirmation identifiers are not allowed.",
            }),
        };
    }

    const now = new Date();
    const pendingDocs = await AgentConfirmation.find({
        confirmationId: { $in: uniqueIds },
        userId: user.id,
        status: "pending",
        expiresAt: { $gt: now },
    }).lean();

    if (pendingDocs.length !== uniqueIds.length) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "CONFIRMATION_INVALID",
                message: "One or more confirmations have expired, were already used, or do not belong to you.",
            }),
        };
    }

    // Legacy confirmations without a server-assigned proposalId must be refreshed
    if (pendingDocs.some((d) => !d.proposalId)) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "LEGACY_CONFIRMATION",
                message: "This confirmation predates proposal binding. Please submit a fresh voice request.",
            }),
        };
    }

    const proposalIds = new Set(pendingDocs.map((d) => d.proposalId));
    if (proposalIds.size !== 1) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "MIXED_PROPOSALS",
                message: "Cannot mix confirmations from different proposals.",
            }),
        };
    }

    const [proposalId] = proposalIds;
    const allProposalPendingCount = await AgentConfirmation.countDocuments({
        userId: user.id,
        proposalId,
        status: "pending",
        expiresAt: { $gt: now },
    });
    if (allProposalPendingCount !== pendingDocs.length) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "INCOMPLETE_PROPOSAL",
                message: "Confirmation batch must include all pending items from the reviewed proposal.",
            }),
        };
    }

    // Check cart staleness against the cart state BEFORE claiming or executing anything
    const initialCart = await Cart.findOne({ userId: user.id }).select("updatedAt").lean();
    const initialVersion = getCartVersion(initialCart);
    const staleItem = pendingDocs.find(
        (c) => c.cartSnapshotVersion && c.cartSnapshotVersion !== initialVersion
    );
    if (staleItem) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "CONFIRMATION_STALE",
                message: "Your cart changed since those confirmations were created. Please send the request again.",
            }),
        };
    }

    // Prevalidate ALL items (live price, availability, stock) before ANY claim/mutation
    const priceChanges = [];
    const stockErrors = [];
    for (const doc of pendingDocs) {
        const check = await prevalidateConfirmation(doc);
        if (!check.ok) {
            if (check.code === "PRICE_CHANGED") {
                priceChanges.push(check.priceChange);
            } else {
                stockErrors.push(check.error);
            }
        }
    }

    if (priceChanges.length > 0) {
        await AgentConfirmation.updateMany(
            { userId: user.id, proposalId, status: "pending" },
            { $set: { status: "cancelled" } }
        );
        const detail = priceChanges
            .map((p) => `${p.productName}: ₹${p.previousPrice} → ₹${p.currentPrice}`)
            .join(", ");
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "PRICE_CHANGED",
                priceChanges,
                message: `Prices changed (${detail}). This proposal was cancelled — please review and confirm a fresh order.`,
            }),
        };
    }

    if (stockErrors.length > 0) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "INSUFFICIENT_STOCK",
                message: stockErrors.join(" "),
            }),
        };
    }

    // Atomically claim each confirmation now that all prevalidations passed
    const claimed = [];
    const skipped = [];
    for (const doc of pendingDocs) {
        const claimedDoc = await AgentConfirmation.findOneAndUpdate(
            {
                confirmationId: doc.confirmationId,
                userId: user.id,
                proposalId,
                status: "pending",
                expiresAt: { $gt: new Date() },
            },
            { $set: { status: "consumed" } },
            { returnDocument: "after" }
        ).lean();
        if (!claimedDoc) {
            skipped.push({ confirmationId: doc.confirmationId, reason: "Expired or already used." });
        } else {
            claimed.push(claimedDoc);
        }
    }

    if (claimed.length === 0) {
        return {
            statusCode: 409,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "CONFIRMATION_INVALID",
                message: "Those confirmations have expired or were already used.",
            }),
        };
    }

    const succeeded = [];
    const failed = [];

    for (const confirmation of claimed) {
        const itemState = {
            ...state,
            requestId: `${state.requestId}-${confirmation.confirmationId}`,
        };
        const result = await executeToolCall({
            toolName: confirmation.toolName,
            rawArgs: confirmation.params,
            state: itemState,
            config,
            bypassIntentCheck: true,
        });
        state.toolExecutions = itemState.toolExecutions;
        if (itemState.cartUpdated) {
            state.cartUpdated = true;
            state.cart = itemState.cart;
        }
        if (result.ok) {
            succeeded.push(confirmation.summary);
        } else {
            failed.push({
                confirmationId: confirmation.confirmationId,
                summary: confirmation.summary,
                error: result.error || "Unable to complete action.",
            });
        }
    }

    logAgentSummary(state, {
        status: failed.length === 0 && skipped.length === 0 ? "complete" : "partial",
        logLevel: config.logLevel,
    });

    const parts = [];
    if (succeeded.length > 0) parts.push(`Done! ${succeeded.join("; ")}.`);
    if (failed.length > 0) parts.push(`Could not complete: ${failed.map((f) => `${f.summary} (${f.error})`).join("; ")}.`);
    if (skipped.length > 0) parts.push(`${skipped.length} confirmation(s) were already used or expired.`);

    return {
        statusCode: succeeded.length > 0 ? 200 : 400,
        body: {
            ...formatAgentResponse({
                state,
                success: succeeded.length > 0,
                status: failed.length === 0 && skipped.length === 0 ? "complete" : succeeded.length > 0 ? "partial" : "failed",
                message: parts.join(" "),
            }),
            batchResults: { succeeded, failed, skipped },
        },
    };
}

/**
 * Cancels one or more pending confirmations belonging strictly to the authenticated user.
 */
async function cancelConfirmations({ confirmationIds, user }) {
    if (!user || !user.id) {
        return { statusCode: 401, body: { success: false, code: "AUTH_REQUIRED", message: "Please log in." } };
    }
    const uniqueIds = [...new Set(confirmationIds)];
    const result = await AgentConfirmation.updateMany(
        {
            confirmationId: { $in: uniqueIds },
            userId: user.id,
            status: "pending",
        },
        { $set: { status: "cancelled" } }
    );
    return {
        statusCode: 200,
        body: {
            success: true,
            cancelledCount: result.modifiedCount ?? 0,
            message: "Pending confirmation cancelled.",
        },
    };
}

/**
 * Bounded Agentic AI Barista orchestration loop using @google/genai Function Calling.
 */
async function runBaristaAgent({
    messages,
    user = null,
    requestId,
    inputSource = "text",
    aiClient = null,
    apiKey = process.env.GEMINI_API_KEY,
    configOverrides = {},
}) {
    const config = getAgentConfig(configOverrides);
    const state = createAgentState({ requestId, user, messages, config, inputSource });

    if (!aiClient && !apiKey) {
        return {
            statusCode: 503,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "AI_NOT_CONFIGURED",
                message: "AI assistant is temporarily unavailable. Please try again later.",
            }),
        };
    }

    const contents = buildInitialContents(state.messages);
    if (!contents) {
        return {
            statusCode: 400,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "VALIDATION_ERROR",
                message: "Conversation must include at least one user message.",
            }),
        };
    }

    if (!acquireConcurrencySlot(state.actorKey, config.maxConcurrentPerUser)) {
        return {
            statusCode: 429,
            body: formatAgentResponse({
                state,
                success: false,
                status: "failed",
                code: "CONCURRENT_LIMIT",
                message: "Please wait for your previous request to finish.",
            }),
        };
    }

    const systemInstruction = buildSystemPrompt({ isAuthenticated: state.isAuthenticated });
    const functionDeclarations = getFunctionDeclarationsForUser({
        isAuthenticated: state.isAuthenticated,
    });

    try {
        while (state.iterations < config.maxIterations) {
            state.iterations += 1;

            if (Date.now() >= state.deadlineAt) {
                logAgentSummary(state, { status: "partial", errorCategory: "TIMEOUT", logLevel: config.logLevel });
                return {
                    statusCode: state.cartUpdated ? 200 : 504,
                    body: formatAgentResponse({
                        state,
                        success: state.cartUpdated,
                        status: "partial",
                        code: "AGENT_TIMEOUT",
                        message: buildRecoveryMessage(state),
                    }),
                };
            }

            let turn;
            try {
                turn = await sendAgentTurn({
                    aiClient,
                    apiKey,
                    models: config.models,
                    systemInstruction,
                    functionDeclarations,
                    contents,
                    timeoutMs: config.modelTimeoutMs,
                    state,
                });
            } catch (aiErr) {
                // If a mutation or tool read already succeeded, recover with real tool result
                if (state.cartUpdated || state.products.length > 0 || state.pendingConfirmation) {
                    logAgentSummary(state, { status: "partial", errorCategory: aiErr.code || "MODEL_ERROR", logLevel: config.logLevel });
                    return {
                        statusCode: 200,
                        body: formatAgentResponse({
                            state,
                            success: true,
                            status: "partial",
                            message: buildRecoveryMessage(state),
                        }),
                    };
                }

                const isRateLimit = aiErr?.status === 429 || aiErr?.code === "RATE_LIMIT";
                logAgentSummary(state, { status: "error", errorCategory: aiErr.code || "AI_UNAVAILABLE", logLevel: config.logLevel });
                return {
                    statusCode: isRateLimit ? 429 : 503,
                    body: formatAgentResponse({
                        state,
                        success: false,
                        status: "failed",
                        code: isRateLimit ? "RATE_LIMIT" : "AI_UNAVAILABLE",
                        message: isRateLimit
                            ? "Our AI Barista is temporarily busy. Please try again in a moment!"
                            : "Sorry, I'm having trouble right now. Please try again in a moment!",
                    }),
                };
            }

            // Final text answer — exit loop
            if (!turn.functionCalls || turn.functionCalls.length === 0) {
                const finalText = turn.text && turn.text.trim().length > 0
                    ? turn.text
                    : buildRecoveryMessage(state);

                logAgentSummary(state, { status: "complete", logLevel: config.logLevel });
                return {
                    statusCode: 200,
                    body: formatAgentResponse({
                        state,
                        success: true,
                        status: "complete",
                        message: finalText,
                    }),
                };
            }

            // Preserve the EXACT model Content object (including thoughtSignature & functionCall.id)
            const modelContent = turn.rawModelContent && Array.isArray(turn.rawModelContent.parts)
                ? {
                      role: turn.rawModelContent.role || "model",
                      parts: turn.rawModelContent.parts,
                  }
                : {
                      role: "model",
                      parts: turn.functionCalls.map((fc) => ({
                          functionCall: {
                              ...(fc.id ? { id: fc.id } : {}),
                              name: fc.name,
                              args: fc.args || {},
                          },
                      })),
                  };

            const responseParts = [];

            for (const fc of turn.functionCalls) {
                // Deadline gate: NEVER execute a new tool/mutation after request expired
                if (Date.now() >= state.deadlineAt) {
                    logAgentSummary(state, { status: "partial", errorCategory: "TIMEOUT", logLevel: config.logLevel });
                    return {
                        statusCode: state.cartUpdated ? 200 : 504,
                        body: formatAgentResponse({
                            state,
                            success: state.cartUpdated,
                            status: "partial",
                            code: "AGENT_TIMEOUT",
                            message: buildRecoveryMessage(state),
                        }),
                    };
                }

                if (state.toolCalls >= config.maxToolCalls) {
                    logAgentSummary(state, { status: "partial", errorCategory: "MAX_TOOL_CALLS", logLevel: config.logLevel });
                    return {
                        statusCode: 200,
                        body: formatAgentResponse({
                            state,
                            success: true,
                            status: "partial",
                            code: "MAX_TOOL_CALLS",
                            message: buildRecoveryMessage(state),
                        }),
                    };
                }

                state.toolCalls += 1;
                const toolResult = await executeToolCall({
                    toolName: fc.name,
                    rawArgs: fc.args || {},
                    state,
                    config,
                });

                // Echo functionCall.id if Gemini provided one (required by Gemini 3.x / @google/genai)
                responseParts.push({
                    functionResponse: {
                        ...(fc.id ? { id: fc.id } : {}),
                        name: fc.name,
                        response: toolResult,
                    },
                });
            }

            // Maintain exact alternating message order: user -> model(functionCall) -> user(functionResponse)
            contents.push(modelContent);
            contents.push({ role: "user", parts: responseParts });
        }

        // Max iterations reached — stop safely with summary
        logAgentSummary(state, { status: "partial", errorCategory: "MAX_ITERATIONS", logLevel: config.logLevel });
        return {
            statusCode: 200,
            body: formatAgentResponse({
                state,
                success: true,
                status: "partial",
                code: "MAX_ITERATIONS",
                message: buildRecoveryMessage(state),
            }),
        };
    } finally {
        releaseConcurrencySlot(state.actorKey);
    }
}

module.exports = {
    runBaristaAgent,
    executeConfirmedAction,
    executeConfirmedBatch,
    cancelConfirmations,
};
