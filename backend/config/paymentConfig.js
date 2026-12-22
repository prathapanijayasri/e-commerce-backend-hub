const PLACEHOLDER_PATTERNS = [
    "replace",
    "your_",
    "your-",
    "changeme",
    "change-me",
    "placeholder",
    "example",
    "dummy_secret",
    "test_secret_here",
];

function isPlaceholderValue(value) {
    const normalized = String(value || "").trim().toLowerCase();
    if (!normalized) return false;
    return PLACEHOLDER_PATTERNS.some((p) => normalized.includes(p));
}

function getPaymentConfig(envInput = process.env) {
    const enabledRaw = String(envInput.RAZORPAY_ENABLED || "false").trim().toLowerCase();
    const mode = String(envInput.RAZORPAY_MODE || "test").trim().toLowerCase();
    const keyId = String(envInput.RAZORPAY_KEY_ID || "").trim();
    const keySecret = String(envInput.RAZORPAY_KEY_SECRET || "").trim();
    const webhookSecret = String(envInput.RAZORPAY_WEBHOOK_SECRET || "").trim();
    const reservationTtlMinutes = Math.min(
        Math.max(Number.parseInt(envInput.PAYMENT_RESERVATION_TTL_MINUTES || "15", 10) || 15, 5),
        60
    );

    return {
        enabled: enabledRaw === "true",
        mode,
        keyId,
        keySecret,
        webhookSecret,
        reservationTtlMinutes,
        currency: "INR",
    };
}

/**
 * Validates Razorpay Test Mode configuration without ever logging or returning secrets.
 * Unconditionally rejects Live Mode and rzp_live_* keys.
 * Fails closed when invalid while allowing ordinary demo checkout to keep running.
 */
function validatePaymentConfig(configInput = null) {
    const cfg = configInput || getPaymentConfig();
    const errors = [];

    if (cfg.mode !== "test") {
        errors.push(`Unsupported RAZORPAY_MODE "${cfg.mode}". Only "test" mode is permitted.`);
    }

    if (cfg.keyId && /^rzp_live_/i.test(cfg.keyId)) {
        errors.push("Live Mode key ID (rzp_live_*) is strictly prohibited. Use a test key ID (rzp_test_*).");
    }

    if (cfg.enabled) {
        if (!cfg.keyId) {
            errors.push("RAZORPAY_KEY_ID is required when RAZORPAY_ENABLED=true.");
        } else if (!/^rzp_test_[A-Za-z0-9]+$/.test(cfg.keyId)) {
            errors.push("RAZORPAY_KEY_ID must be a valid Test Mode key starting with 'rzp_test_'.");
        }
        if (!cfg.keySecret) {
            errors.push("RAZORPAY_KEY_SECRET is required when RAZORPAY_ENABLED=true.");
        } else if (cfg.keySecret.length < 12 || isPlaceholderValue(cfg.keySecret)) {
            errors.push("RAZORPAY_KEY_SECRET is malformed or uses a placeholder value.");
        }
        if (cfg.webhookSecret && (cfg.webhookSecret.length < 12 || isPlaceholderValue(cfg.webhookSecret))) {
            errors.push("RAZORPAY_WEBHOOK_SECRET is malformed or uses a placeholder value.");
        }
    }

    return {
        valid: errors.length === 0,
        enabled: cfg.enabled && errors.length === 0,
        mode: cfg.mode === "test" ? "test" : "disabled",
        webhookConfigured: Boolean(cfg.webhookSecret) && !isPlaceholderValue(cfg.webhookSecret) && cfg.webhookSecret.length >= 12,
        reservationTtlMinutes: cfg.reservationTtlMinutes,
        currency: "INR",
        errors,
    };
}

function getPublicPaymentStatus(configInput = null) {
    const status = validatePaymentConfig(configInput);
    return {
        enabled: status.enabled,
        mode: status.enabled ? "test" : "disabled",
        provider: "razorpay",
        currency: "INR",
        reservationTtlMinutes: status.reservationTtlMinutes,
        webhookConfigured: status.webhookConfigured,
        notice: "Test Mode — simulated payment only. No real money will be charged.",
        ...(process.env.NODE_ENV !== "production" && configInput && configInput.mockGateway === true
            ? { mockGateway: true }
            : {}),
        disabledReason: status.enabled
            ? null
            : status.errors.length > 0
            ? "Razorpay Test Mode configuration is invalid."
            : "Razorpay Test Mode is disabled by server configuration.",
    };
}

module.exports = {
    getPaymentConfig,
    validatePaymentConfig,
    getPublicPaymentStatus,
    isPlaceholderValue,
};
