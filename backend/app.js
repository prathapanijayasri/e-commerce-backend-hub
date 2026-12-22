const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");

const { getEnv, getCorsOrigins, parseTrustProxy } = require("./config/env");
const { createRateLimiters } = require("./middleware/rateLimit");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const createAuthRoutes = require("./routes/authRoutes");
const cartRoutes = require("./routes/cartRoutes");
const orderRoutes = require("./routes/orderRoutes");
const productRoutes = require("./routes/productRoutes");
const preferenceRoutes = require("./routes/preferenceRoutes");
const recommendationRoutes = require("./routes/recommendationRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { createPaymentRoutes } = require("./routes/paymentRoutes");
const { createRazorpayWebhookHandler } = require("./routes/paymentWebhookRoutes");
const createChatRoutes = require("./routes/chat");

/**
 * Shared Express application factory used by:
 * - backend/server.js (local dev & Render)
 * - api/index.js (Vercel serverless)
 * - Automated tests (supertest)
 *
 * Does NOT call app.listen().
 */
function createApp(options = {}) {
    const env = getEnv();
    const rateLimitConfig = {
        ...env.rateLimit,
        ...(options.rateLimit || {}),
    };

    const app = express();

    // Configure trusted proxy for Render / Vercel so rate-limit uses real client IP
    app.set("trust proxy", parseTrustProxy(env.trustProxy));

    // Security headers
    app.use(helmet());

    // Environment-aware CORS (preserves localhost dev regex and Vercel domains)
    const allowedOrigins = options.corsOrigins || getCorsOrigins();
    app.use(
        cors({
            origin: (origin, callback) => {
                // Allow non-browser requests (curl, server-to-server, mobile)
                if (!origin) return callback(null, true);

                const isAllowed = allowedOrigins.some((allowed) =>
                    allowed instanceof RegExp ? allowed.test(origin) : allowed === origin
                );

                if (isAllowed) {
                    return callback(null, true);
                }

                return callback(new Error("Not allowed by CORS"));
            },
            credentials: true,
        })
    );

    // CRITICAL: Register Razorpay raw-body webhook BEFORE global express.json()
    app.post(
        "/api/payments/webhook/razorpay",
        ...createRazorpayWebhookHandler({
            paymentClient: options.paymentClient,
            paymentConfigOverride: options.paymentConfigOverride,
        })
    );

    // Body size limit to defend against oversized payload DoS
    app.use(express.json({ limit: "100kb" }));

    // Rate limiters (in-memory per instance; see middleware/rateLimit.js note)
    const { globalLimiter, authLimiter, chatLimiter } = createRateLimiters(rateLimitConfig);
    app.use("/api", globalLimiter);

    // Health check & root endpoints
    app.get("/", (req, res) => {
        res.send("Backend Running");
    });

    app.get("/api/health", (req, res) => {
        const dbStates = {
            0: "disconnected",
            1: "connected",
            2: "connecting",
            3: "disconnecting",
        };
        const readyState = mongoose.connection.readyState;

        return res.status(200).json({
            status: "ok",
            database: dbStates[readyState] || "unknown",
            timestamp: new Date().toISOString(),
        });
    });

    // Routes
    app.use("/api/auth", createAuthRoutes({ authLimiter }));
    app.use("/api/cart", cartRoutes);
    app.use("/api/orders", orderRoutes);
    app.use("/api/products", productRoutes);
    app.use("/api/preferences", preferenceRoutes);
    app.use("/api/recommendations", recommendationRoutes);
    app.use(
        "/api/admin",
        adminRoutes.createAdminRoutes({
            analystAiClient: options.analystAiClient,
            paymentClient: options.paymentClient,
        })
    );
    app.use(
        "/api/payments",
        createPaymentRoutes({
            paymentClient: options.paymentClient,
            paymentConfigOverride: options.paymentConfigOverride,
        })
    );
    app.use(
        "/api/chat",
        createChatRoutes({
            chatLimiter,
            aiClient: options.aiClient,
            getMenuFn: options.getMenuFn,
            timeoutMs: options.aiTimeoutMs || env.ai.timeoutMs,
            maxHistoryMessages: options.maxHistoryMessages || env.ai.maxHistoryMessages,
            maxMessageLength: options.maxMessageLength || env.ai.maxMessageLength,
        })
    );

    // Development-only extension hook (never executed in production)
    if (process.env.NODE_ENV !== "production" && typeof options.beforeNotFound === "function") {
        options.beforeNotFound(app);
    }

    // 404 & centralized error handler
    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

module.exports = {
    createApp,
};
