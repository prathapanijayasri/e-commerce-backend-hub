const DEFAULT_PROD_ORIGINS = [
    "https://e-commerce-backend-hub.vercel.app",
    /\.vercel\.app$/,
];

const DEFAULT_DEV_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:8080",
    "http://localhost:8081",
    "http://localhost:3000",
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
];

// Known insecure placeholder secrets that must never be used in production
const INSECURE_SECRET_PATTERNS = [
    "secret",
    "mysecret",
    "my_secret",
    "jwt_secret",
    "jwtsecret",
    "changeme",
    "change-me",
    "replace-with-a-long-random-secret",
    "your-secret",
    "your_jwt_secret",
    "default",
    "password",
    "123456",
    "test",
];

function isInsecurePlaceholderSecret(secret) {
    const normalized = secret.trim().toLowerCase();
    return INSECURE_SECRET_PATTERNS.some(
        (pattern) => normalized === pattern || normalized.startsWith("replace-with-") || normalized.startsWith("your-")
    );
}

function getEnv() {
    const nodeEnv = process.env.NODE_ENV || "development";
    const isProduction = nodeEnv === "production";

    return {
        nodeEnv,
        isProduction,
        port: Number.parseInt(process.env.PORT || "5001", 10),
        mongoUri: process.env.MONGO_URI || "",
        jwtSecret: process.env.JWT_SECRET || "",
        geminiApiKey: process.env.GEMINI_API_KEY || "",
        corsOrigins: process.env.CORS_ORIGINS || "",
        trustProxy: process.env.TRUST_PROXY || (isProduction ? "1" : "false"),
        rateLimit: {
            windowMs: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || String(15 * 60 * 1000), 10),
            globalMax: Number.parseInt(process.env.RATE_LIMIT_MAX || "200", 10),
            authWindowMs: Number.parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS || String(15 * 60 * 1000), 10),
            authMax: Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || "20", 10),
            chatWindowMs: Number.parseInt(process.env.CHAT_RATE_LIMIT_WINDOW_MS || String(60 * 1000), 10),
            chatMax: Number.parseInt(process.env.CHAT_RATE_LIMIT_MAX || "15", 10),
        },
        ai: {
            timeoutMs: Number.parseInt(process.env.AI_TIMEOUT_MS || "15000", 10),
            maxHistoryMessages: Number.parseInt(process.env.AI_MAX_HISTORY || "12", 10),
            maxMessageLength: Number.parseInt(process.env.AI_MAX_MESSAGE_LENGTH || "500", 10),
        },
    };
}

/**
 * Validates that required server environment variables are present and safe.
 * Never logs or includes secret values in error messages.
 */
function validateRequiredEnv(options = {}) {
    const { requireMongo = true, requireJwt = true } = options;
    const env = getEnv();
    const missing = [];

    if (requireMongo && !env.mongoUri) missing.push("MONGO_URI");
    if (requireJwt && !env.jwtSecret) missing.push("JWT_SECRET");

    if (missing.length > 0) {
        throw new Error(`Missing required environment variable(s): ${missing.join(", ")}`);
    }

    if (requireJwt) {
        const trimmedSecret = env.jwtSecret.trim();
        const isWeak = trimmedSecret.length < 32;
        const isPlaceholder = isInsecurePlaceholderSecret(trimmedSecret);

        if (env.isProduction) {
            if (isWeak || isPlaceholder) {
                throw new Error(
                    "Insecure JWT_SECRET detected for production. Configure a unique cryptographically random secret of at least 32 characters."
                );
            }
        } else if (isPlaceholder) {
            console.warn("WARNING: JWT_SECRET looks like a placeholder. Replace it with a strong random secret (32+ chars).");
        } else if (isWeak) {
            console.warn("WARNING: JWT_SECRET is shorter than 32 characters. Use a long random secret (32+ chars) before deploying to production.");
        }
    }

    return env;
}

function getCorsOrigins() {
    const env = getEnv();
    const customOrigins = env.corsOrigins
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

    if (customOrigins.length > 0) {
        return env.isProduction
            ? [...customOrigins, ...DEFAULT_PROD_ORIGINS]
            : [...DEFAULT_DEV_ORIGINS, ...customOrigins, ...DEFAULT_PROD_ORIGINS];
    }

    return env.isProduction
        ? [...DEFAULT_PROD_ORIGINS]
        : [...DEFAULT_DEV_ORIGINS, ...DEFAULT_PROD_ORIGINS];
}

function parseTrustProxy(value) {
    if (value === "true") return true;
    if (value === "false" || !value) return false;
    const asNumber = Number.parseInt(value, 10);
    if (!Number.isNaN(asNumber)) return asNumber;
    return value;
}

module.exports = {
    getEnv,
    validateRequiredEnv,
    isInsecurePlaceholderSecret,
    getCorsOrigins,
    parseTrustProxy,
};
