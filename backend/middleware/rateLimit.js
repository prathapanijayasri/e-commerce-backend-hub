const { rateLimit } = require("express-rate-limit");

/**
 * NOTE: express-rate-limit uses an in-memory store by default.
 * In serverless (Vercel) or multi-instance deployments, each instance
 * tracks counters independently. For true distributed rate limiting,
 * configure a shared store such as Redis in a future phase.
 */

function createLimiter({ windowMs, max, message }) {
    return rateLimit({
        windowMs,
        max,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) => {
            res.status(429).json({
                message,
                code: "RATE_LIMIT_EXCEEDED",
            });
        },
    });
}

function createRateLimiters(config) {
    return {
        globalLimiter: createLimiter({
            windowMs: config.windowMs,
            max: config.globalMax,
            message: "Too many requests. Please try again later.",
        }),
        authLimiter: createLimiter({
            windowMs: config.authWindowMs,
            max: config.authMax,
            message: "Too many authentication attempts. Please try again later.",
        }),
        chatLimiter: createLimiter({
            windowMs: config.chatWindowMs,
            max: config.chatMax,
            message: "Too many chat messages. Please slow down and try again shortly.",
        }),
    };
}

module.exports = {
    createRateLimiters,
};
