const crypto = require("crypto");
const { getPaymentConfig, validatePaymentConfig } = require("../../config/paymentConfig");
const { AppError } = require("../../middleware/errorHandler");

function safeCompareHexSignature(expectedHex, providedHex) {
    if (typeof expectedHex !== "string" || typeof providedHex !== "string") return false;
    const a = expectedHex.trim().toLowerCase();
    const b = providedHex.trim().toLowerCase();
    if (!a || !b || a.length !== b.length || !/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) {
        return false;
    }
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function computePaymentSignature({ orderId, paymentId, keySecret }) {
    return crypto
        .createHmac("sha256", keySecret)
        .update(`${orderId}|${paymentId}`, "utf8")
        .digest("hex");
}

function computeWebhookSignature({ rawBody, webhookSecret }) {
    const buffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ""), "utf8");
    return crypto.createHmac("sha256", webhookSecret).update(buffer).digest("hex");
}

function sha256Hex(input) {
    const buffer = Buffer.isBuffer(input) ? input : Buffer.from(String(input || ""), "utf8");
    return crypto.createHash("sha256").update(buffer).digest("hex");
}

function redactPaymentError(err, fallback = "Payment provider error.") {
    if (!err) return fallback;
    const raw =
        (err.error && typeof err.error.description === "string" && err.error.description) ||
        (typeof err.description === "string" && err.description) ||
        (typeof err.message === "string" && err.message) ||
        fallback;
    return String(raw)
        .replace(/rzp_(test|live)_[a-zA-Z0-9]+/gi, "[REDACTED_KEY]")
        .replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]")
        .replace(/signature[=:]\s*\S+/gi, "signature=[REDACTED]")
        .slice(0, 240);
}

/**
 * Official Razorpay Node.js SDK adapter (TEST MODE ONLY).
 * Zero business logic; fails closed if configuration is invalid or disabled.
 */
class RazorpayTestClient {
    constructor(configOverride = null) {
        this._configOverride = configOverride;
        this._sdk = null;
        this._sdkKeyId = null;
    }

    getProviderName() {
        return "razorpay";
    }

    _getRawConfig() {
        return this._configOverride || getPaymentConfig();
    }

    _getValidatedConfig({ requireWebhookSecret = false } = {}) {
        const cfg = this._getRawConfig();
        const status = validatePaymentConfig(cfg);
        if (!status.valid) {
            throw new AppError(503, status.errors[0] || "Invalid Razorpay Test Mode configuration.", "PAYMENT_CONFIG_INVALID");
        }
        if (!cfg.enabled) {
            throw new AppError(503, "Razorpay Test Mode is disabled.", "PAYMENTS_DISABLED");
        }
        if (requireWebhookSecret && !status.webhookConfigured) {
            throw new AppError(503, "Razorpay webhook secret is not configured.", "WEBHOOK_SECRET_MISSING");
        }
        return cfg;
    }

    _getSdk() {
        const cfg = this._getValidatedConfig();
        if (!this._sdk || this._sdkKeyId !== cfg.keyId) {
            const Razorpay = require("razorpay");
            this._sdk = new Razorpay({ key_id: cfg.keyId, key_secret: cfg.keySecret });
            this._sdkKeyId = cfg.keyId;
        }
        return this._sdk;
    }

    getPublicKeyId() {
        return this._getValidatedConfig().keyId;
    }

    async createOrder({ amountInMinorUnits, currency = "INR", receipt, notes = {} }) {
        return this._getSdk().orders.create({
            amount: amountInMinorUnits,
            currency,
            receipt,
            payment_capture: 1,
            notes,
        });
    }

    async fetchOrder(providerOrderId) {
        return this._getSdk().orders.fetch(providerOrderId);
    }

    async fetchOrderPayments(providerOrderId) {
        return this._getSdk().orders.fetchPayments(providerOrderId);
    }

    async listOrdersByReceipt(receipt) {
        const sdk = this._getSdk();
        if (typeof sdk.orders.all !== "function") return { items: [] };
        return sdk.orders.all({ receipt, count: 5 });
    }

    async fetchPayment(providerPaymentId) {
        return this._getSdk().payments.fetch(providerPaymentId);
    }

    async createRefund({ providerPaymentId, amountInMinorUnits, notes = {} }) {
        return this._getSdk().payments.refund(providerPaymentId, {
            amount: amountInMinorUnits,
            notes,
        });
    }

    async fetchRefund(providerPaymentId, providerRefundId) {
        return this._getSdk().payments.fetchRefund(providerPaymentId, providerRefundId);
    }

    verifyPaymentSignature({ orderId, paymentId, signature }) {
        const cfg = this._getValidatedConfig();
        const expected = computePaymentSignature({ orderId, paymentId, keySecret: cfg.keySecret });
        return safeCompareHexSignature(expected, signature);
    }

    verifyWebhookSignature({ rawBody, signature }) {
        const cfg = this._getValidatedConfig({ requireWebhookSecret: true });
        const expected = computeWebhookSignature({ rawBody, webhookSecret: cfg.webhookSecret });
        return safeCompareHexSignature(expected, signature);
    }
}

module.exports = {
    RazorpayTestClient,
    safeCompareHexSignature,
    computePaymentSignature,
    computeWebhookSignature,
    sha256Hex,
    redactPaymentError,
};
