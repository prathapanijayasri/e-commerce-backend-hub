const mongoose = require("mongoose");

const PAYMENT_STATES = Object.freeze([
    "initiated",
    "provider_order_created",
    "authorized",
    "captured",
    "failed",
    "expired",
    "reconciliation_required",
    "refund_pending",
    "partially_refunded",
    "refunded",
]);

const REFUND_STATES = Object.freeze([
    "none",
    "pending",
    "partially_refunded",
    "refunded",
    "failed",
]);

const snapshotItemSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        productCode: { type: String, required: true, trim: true, lowercase: true },
        productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPriceInMinorUnits: { type: Number, required: true, min: 0 },
        price: { type: Number, required: true, min: 0 },
        lineTotalInMinorUnits: { type: Number, required: true, min: 0 },
        lineTotal: { type: Number, required: true, min: 0 },
    },
    { _id: false }
);

const refundRecordSchema = new mongoose.Schema(
    {
        refundKey: { type: String, required: true, trim: true },
        providerRefundId: { type: String, trim: true, default: null },
        amountInMinorUnits: { type: Number, required: true, min: 1 },
        status: { type: String, enum: ["pending", "processed", "failed", "reconciliation_required"], default: "pending" },
        reason: { type: String, default: "", maxlength: 240 },
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        createdAt: { type: Date, default: Date.now },
        processedAt: { type: Date, default: null },
    },
    { _id: false }
);

const paymentSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
        provider: { type: String, enum: ["razorpay"], default: "razorpay", required: true },
        mode: { type: String, enum: ["test"], default: "test", required: true, immutable: true },
        providerOrderId: { type: String, trim: true, default: null },
        providerPaymentId: { type: String, trim: true, default: null },
        receipt: { type: String, required: true, trim: true, immutable: true },
        amountInMinorUnits: {
            type: Number,
            required: true,
            min: 100,
            validate: { validator: Number.isSafeInteger, message: "Amount must be a safe integer in paise." },
        },
        refundedAmountInMinorUnits: { type: Number, default: 0, min: 0 },
        currency: { type: String, enum: ["INR"], default: "INR", required: true },
        status: { type: String, enum: PAYMENT_STATES, default: "initiated", required: true },
        refundStatus: { type: String, enum: REFUND_STATES, default: "none", required: true },
        reservationId: { type: mongoose.Schema.Types.ObjectId, ref: "InventoryReservation", default: null },
        idempotencyKey: { type: String, required: true, trim: true, maxlength: 128 },
        requestHash: { type: String, required: true, trim: true },
        cartSnapshotVersion: { type: String, default: null },
        snapshotItems: {
            type: [snapshotItemSchema],
            required: true,
            validate: { validator: (a) => Array.isArray(a) && a.length > 0, message: "Snapshot must contain items." },
        },
        failedAttemptIds: { type: [String], default: [] },
        failureCategory: { type: String, trim: true, default: null, maxlength: 100 },
        safeFailureReason: { type: String, trim: true, default: null, maxlength: 240 },
        reconciliationReason: { type: String, trim: true, default: null, maxlength: 240 },
        refunds: { type: [refundRecordSchema], default: [] },
        verifiedAt: { type: Date, default: null },
        capturedAt: { type: Date, default: null },
        finalizedAt: { type: Date, default: null },
        statusHistory: {
            type: [
                {
                    status: { type: String, required: true },
                    source: { type: String, default: "system" },
                    note: { type: String, default: "", maxlength: 240 },
                    changedAt: { type: Date, default: Date.now },
                    _id: false,
                },
            ],
            default: [],
        },
    },
    { timestamps: true }
);

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
paymentSchema.index({ receipt: 1 }, { unique: true });
paymentSchema.index(
    { providerOrderId: 1 },
    { unique: true, partialFilterExpression: { providerOrderId: { $type: "string" } } }
);
paymentSchema.index(
    { providerPaymentId: 1 },
    { unique: true, partialFilterExpression: { providerPaymentId: { $type: "string" } } }
);

module.exports = mongoose.model("Payment", paymentSchema);
module.exports.PAYMENT_STATES = PAYMENT_STATES;
module.exports.REFUND_STATES = REFUND_STATES;
