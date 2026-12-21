const express = require("express");
const { z } = require("zod");

const { optionalAuth, verifyToken } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const { runBaristaAgent, executeConfirmedAction } = require("../ai/baristaAgent");
const { createRequestId } = require("../ai/agentState");

function createChatRoutes({
    chatLimiter,
    aiClient,
    getMenuFn,
    timeoutMs = 15000,
    maxHistoryMessages = 12,
    maxMessageLength = 500,
    maxIterations,
    maxToolCalls,
    logLevel,
} = {}) {
    const router = express.Router();
    const limiterMiddleware = chatLimiter ? [chatLimiter] : [];

    const chatSchema = z.object({
        messages: z
            .array(
                z.object({
                    role: z.enum(["user", "assistant"], {
                        errorMap: () => ({ message: "Message role must be 'user' or 'assistant'." }),
                    }),
                    content: z
                        .string({ required_error: "Message content is required." })
                        .trim()
                        .min(1, "Message content cannot be empty.")
                        .max(maxMessageLength, `Message cannot exceed ${maxMessageLength} characters.`),
                })
            )
            .min(1, "Messages array cannot be empty.")
            .max(maxHistoryMessages, `Conversation history cannot exceed ${maxHistoryMessages} messages.`),
    });

    const confirmSchema = z.object({
        confirmationId: z.string().trim().min(4).max(64),
    });

    // POST /api/chat — Agentic AI Barista with Gemini Function Calling
    router.post("/", ...limiterMiddleware, optionalAuth, validateBody(chatSchema), async (req, res) => {
        const requestId =
            req.header("Idempotency-Key")?.trim() ||
            req.header("X-Request-Id")?.trim() ||
            createRequestId();

        // Preserve graceful menu check when a test explicitly injects getMenuFn
        if (typeof getMenuFn === "function") {
            try {
                const injectedMenu = await getMenuFn(20);
                if (!Array.isArray(injectedMenu) || injectedMenu.length === 0) {
                    return res.status(503).json({
                        success: false,
                        message: "No drinks are currently available to recommend. Please check back shortly.",
                        code: "MENU_EMPTY",
                    });
                }
            } catch (dbErr) {
                console.error("[CHAT] Failed to load menu from database:", dbErr.message);
                return res.status(503).json({
                    success: false,
                    message: "Unable to load our current menu right now. Please try again in a moment.",
                    code: "MENU_UNAVAILABLE",
                });
            }
        }

        const configOverrides = {
            modelTimeoutMs: timeoutMs,
            maxHistoryMessages,
            maxMessageLength,
            ...(maxIterations ? { maxIterations } : {}),
            ...(maxToolCalls ? { maxToolCalls } : {}),
            ...(logLevel ? { logLevel } : {}),
        };

        const outcome = await runBaristaAgent({
            messages: req.body.messages,
            user: req.user || null,
            requestId,
            aiClient,
            configOverrides,
        });

        return res.status(outcome.statusCode).json(outcome.body);
    });

    // POST /api/chat/confirm — Execute a single-use server-side pending confirmation
    router.post("/confirm", ...limiterMiddleware, verifyToken, validateBody(confirmSchema), async (req, res) => {
        const requestId =
            req.header("Idempotency-Key")?.trim() ||
            req.header("X-Request-Id")?.trim() ||
            createRequestId();
        const outcome = await executeConfirmedAction({
            confirmationId: req.body.confirmationId,
            user: req.user,
            requestId,
            configOverrides: logLevel ? { logLevel } : {},
        });

        return res.status(outcome.statusCode).json(outcome.body);
    });

    return router;
}

module.exports = createChatRoutes;
