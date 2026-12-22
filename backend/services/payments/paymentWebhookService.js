const Payment = require("../../models/Payment");
const PaymentEvent = require("../../models/PaymentEvent");
const { AppError } = require("../../middleware/errorHandler");
const { sha256Hex, redactPaymentError } = require("./razorpayClient");
const { finalizeCapturedPayment, isCapturedOrLater, CAPTURED_OR_LATER } = require("./paymentVerificationService");

const SUPPORTED_EVENTS = new Set(["payment.authorized", "payment.captured", "payment.failed", "order.paid"]);

async function processRazorpayWebhook({ rawBody, signature, eventIdHeader, client }) {
    if (!signature || typeof signature !== "string") {
        throw new AppError(400, "Missing webhook signature.", "MISSING_WEBHOOK_SIGNATURE");
    }

    const rawBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody || ""), "utf8");
    if (!client.verifyWebhookSignature({ rawBody: rawBuffer, signature })) {
        throw new AppError(400, "Invalid webhook signature.", "INVALID_WEBHOOK_SIGNATURE");
    }

    let payload;
    try {
        payload = JSON.parse(rawBuffer.toString("utf8"));
    } catch {
        throw new AppError(400, "Malformed webhook JSON payload.", "INVALID_WEBHOOK_PAYLOAD");
    }

    const eventType = String(payload?.event || "").trim();
    const payloadHash = sha256Hex(rawBuffer);
    const providerEventId = String(eventIdHeader || "").trim() || `hash_${payloadHash}`;
    const paymentEntity = payload?.payload?.payment?.entity || null;
    const orderEntity = payload?.payload?.order?.entity || null;
    const providerOrderId = String(paymentEntity?.order_id || orderEntity?.id || "").trim() || null;
    const providerPaymentId = String(paymentEntity?.id || "").trim() || null;

    let eventRecord;
    try {
        eventRecord = await PaymentEvent.create({
            provider: "razorpay",
            providerEventId,
            eventType: eventType || "unknown",
            processingStatus: "processing",
            payloadHash,
            providerOrderId,
            providerPaymentId,
            attemptCount: 1,
            receivedAt: new Date(),
        });
    } catch (err) {
        if (err && err.code === 11000) {
            const existing = await PaymentEvent.findOne({ provider: "razorpay", providerEventId }).lean();
            if (existing && (existing.processingStatus === "processed" || existing.processingStatus === "ignored")) {
                return { status: "duplicate_ignored", eventType, providerEventId };
            }
            if (existing && existing.processingStatus === "failed") {
                eventRecord = await PaymentEvent.findOneAndUpdate(
                    { _id: existing._id },
                    { $set: { processingStatus: "processing" }, $inc: { attemptCount: 1 } },
                    { returnDocument: "after" }
                );
            } else {
                return { status: "already_processing", eventType, providerEventId };
            }
        } else {
            throw err;
        }
    }

    try {
        if (!SUPPORTED_EVENTS.has(eventType) || !providerOrderId) {
            await PaymentEvent.updateOne({ _id: eventRecord._id }, { $set: { processingStatus: "ignored", processedAt: new Date() } });
            return { status: "ignored", eventType, providerEventId };
        }

        const localPayment = await Payment.findOne({ providerOrderId }).lean();
        if (!localPayment) {
            await PaymentEvent.updateOne(
                { _id: eventRecord._id },
                { $set: { processingStatus: "ignored", processedAt: new Date(), lastSafeError: "Unknown order reference." } }
            );
            return { status: "ignored_unknown_order", eventType, providerEventId };
        }

        let outcome = "processed";
        if (eventType === "payment.captured" || eventType === "order.paid") {
            let authoritative = paymentEntity || {
                id: providerPaymentId,
                order_id: providerOrderId,
                amount: orderEntity?.amount_paid ?? orderEntity?.amount,
                currency: orderEntity?.currency,
                status: "captured",
            };
            if (providerPaymentId && typeof client.fetchPayment === "function") {
                authoritative = await client.fetchPayment(providerPaymentId);
            }
            const res = await finalizeCapturedPayment({
                paymentId: localPayment._id,
                providerPayment: authoritative,
                source: `webhook:${eventType}`,
            });
            outcome = res.reconciliationRequired ? "reconciliation_required" : "finalized";
        } else if (eventType === "payment.authorized") {
            if (!isCapturedOrLater(localPayment.status)) {
                await Payment.updateOne(
                    { _id: localPayment._id, status: { $nin: [...CAPTURED_OR_LATER] } },
                    { $set: { status: "authorized", providerPaymentId: providerPaymentId || localPayment.providerPaymentId } }
                );
            }
        } else if (eventType === "payment.failed") {
            if (!isCapturedOrLater(localPayment.status) && !localPayment.orderId) {
                const safeReason = redactPaymentError({ message: paymentEntity?.error_description || "Simulated test payment failed." });
                await Payment.updateOne(
                    { _id: localPayment._id, status: { $nin: [...CAPTURED_OR_LATER] }, orderId: null },
                    {
                        $set: { status: "failed", failureCategory: String(paymentEntity?.error_code || "PAYMENT_FAILED").slice(0, 100), safeFailureReason: safeReason },
                        ...(providerPaymentId ? { $addToSet: { failedAttemptIds: providerPaymentId } } : {}),
                        $push: { statusHistory: { status: "failed", source: "webhook:payment.failed", note: safeReason, changedAt: new Date() } },
                    }
                );
            } else if (providerPaymentId) {
                await Payment.updateOne({ _id: localPayment._id }, { $addToSet: { failedAttemptIds: providerPaymentId } });
            }
        }

        await PaymentEvent.updateOne(
            { _id: eventRecord._id },
            { $set: { processingStatus: "processed", processedAt: new Date(), lastSafeError: null } }
        );
        return { status: outcome, eventType, providerEventId };
    } catch (err) {
        await PaymentEvent.updateOne(
            { _id: eventRecord._id },
            { $set: { processingStatus: "failed", lastSafeError: redactPaymentError(err) } }
        ).catch(() => {});
        throw err;
    }
}

module.exports = {
    SUPPORTED_EVENTS,
    processRazorpayWebhook,
};
