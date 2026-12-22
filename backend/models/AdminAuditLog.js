const mongoose = require("mongoose");

/**
 * Append-only administrative audit log collection.
 * Note: Database records are application-level append-only (no update/delete
 * endpoints exist in the admin API), not cryptographically tamper-proof.
 */
const adminAuditLogSchema = new mongoose.Schema(
    {
        administratorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        action: {
            type: String,
            required: true,
            trim: true,
            maxlength: 80,
        },
        entityType: {
            type: String,
            required: true,
            enum: ["product", "inventory", "order", "security"],
        },
        entityId: {
            type: String,
            required: true,
            trim: true,
            maxlength: 128,
        },
        before: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
        },
        after: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
        },
        reason: {
            type: String,
            default: "",
            trim: true,
            maxlength: 300,
        },
        requestId: {
            type: String,
            default: "",
            trim: true,
            maxlength: 128,
        },
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
adminAuditLogSchema.index({ administratorId: 1, createdAt: -1 });

module.exports = mongoose.model("AdminAuditLog", adminAuditLogSchema);
