const mongoose = require("mongoose");

const paymentEventSchema = new mongoose.Schema(
    {
        provider: { type: String, enum: ["razorpay"], default: "razorpay", required: true },
        providerEventId: { type: String, required: true, trim: true, maxlength: 200 },
        eventType: { type: String, required: true, trim: true, maxlength: 100 },
        processingStatus: {
            type: String,
            enum: ["received", "processing", "processed", "ignored", "failed"],
            default: "received",
            required: true,
        },
        payloadHash: { type: String, required: true, trim: true },
        providerOrderId: { type: String, trim: true, default: null },
        providerPaymentId: { type: String, trim: true, default: null },
        attemptCount: { type: Number, default: 1, min: 1 },
        receivedAt: { type: Date, default: Date.now, required: true },
        processedAt: { type: Date, default: null },
        lastSafeError: { type: String, trim: true, default: null, maxlength: 240 },
    },
    { timestamps: true }
);

paymentEventSchema.index({ provider: 1, providerEventId: 1 }, { unique: true });
paymentEventSchema.index({ processingStatus: 1, receivedAt: -1 });
paymentEventSchema.index({ providerOrderId: 1 });

module.exports = mongoose.model("PaymentEvent", paymentEventSchema);
