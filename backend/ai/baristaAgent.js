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
    if (state.pendingConfirmation) {
        return `Please confirm: ${state.pendingConfirmation.summary}?`;
    }
    return "Sorry, I'm having trouble completing that response right now. Please try again in a moment!";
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

    // Reject stale confirmations if the user's cart changed since creation
    if (confirmation.cartSnapshotVersion) {
        const currentCart = await Cart.findOne({ userId: user.id }).select("updatedAt").lean();
        const currentVersion = getCartVersion(currentCart);
        if (currentVersion !== confirmation.cartSnapshotVersion) {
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
 * Bounded Agentic AI Barista orchestration loop using @google/genai Function Calling.
 */
async function runBaristaAgent({
    messages,
    user = null,
    requestId,
    aiClient = null,
    apiKey = process.env.GEMINI_API_KEY,
    configOverrides = {},
}) {
    const config = getAgentConfig(configOverrides);
    const state = createAgentState({ requestId, user, messages, config });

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
};
