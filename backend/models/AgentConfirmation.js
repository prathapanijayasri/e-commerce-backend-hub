const mongoose = require("mongoose");

/**
 * Server-side short-lived, single-use pending confirmation for ambiguous
 * or multi-step AI cart mutations.
 */
const agentConfirmationSchema = new mongoose.Schema(
    {
        confirmationId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        proposalId: {
            type: String,
            default: null,
            trim: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        toolName: {
            type: String,
            required: true,
            enum: ["addToCart", "updateCart", "removeFromCart"],
        },
        params: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
        },
        // Authoritative unit price in integer minor units (paise) when proposal was created
        reviewedUnitPriceMinor: {
            type: Number,
            default: null,
            min: 0,
        },
        summary: {
            type: String,
            required: true,
            maxlength: 300,
        },
        // Snapshot of user's cart updatedAt when created to invalidate stale confirmations
        cartSnapshotVersion: {
            type: String,
            default: null,
        },
        status: {
            type: String,
            enum: ["pending", "consumed", "cancelled", "expired"],
            default: "pending",
        },
        expiresAt: {
            type: Date,
            required: true,
            default: () => new Date(Date.now() + 10 * 60 * 1000),
        },
    },
    { timestamps: true }
);

agentConfirmationSchema.index({ userId: 1, status: 1 });
agentConfirmationSchema.index({ userId: 1, proposalId: 1, status: 1 });
agentConfirmationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("AgentConfirmation", agentConfirmationSchema);
