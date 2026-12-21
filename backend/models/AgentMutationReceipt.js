const mongoose = require("mongoose");

/**
 * Durable idempotency receipt for AI-initiated cart mutations.
 * Prevents duplicate addToCart / updateCart / removeFromCart execution
 * across retries, model fallbacks, or serverless instances.
 */
const agentMutationReceiptSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        operationKey: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        toolName: {
            type: String,
            required: true,
            trim: true,
        },
        payloadHash: {
            type: String,
            required: true,
        },
        result: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
        },
        expiresAt: {
            type: Date,
            default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
    },
    { timestamps: true }
);

agentMutationReceiptSchema.index({ userId: 1, operationKey: 1 }, { unique: true });
agentMutationReceiptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("AgentMutationReceipt", agentMutationReceiptSchema);
