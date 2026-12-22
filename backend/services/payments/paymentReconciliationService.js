const mongoose = require("mongoose");
const Payment = require("../../models/Payment");
const InventoryReservation = require("../../models/InventoryReservation");
const { releaseReservationTransactional } = require("./inventoryReservationService");
const { finalizeCapturedPayment, isCapturedOrLater, CAPTURED_OR_LATER } = require("./paymentVerificationService");
const { redactPaymentError } = require("./razorpayClient");

async function reconcilePaymentById({ paymentId, client, reason = "reconciliation" }) {
    const payment = await Payment.findById(paymentId);
    if (!payment) return { action: "not_found", paymentId: String(paymentId) };
    if (payment.orderId && isCapturedOrLater(payment.status)) {
        return { action: "already_finalized", paymentId: payment._id.toString() };
    }

    if (!payment.providerOrderId) {
        try {
            const lookup = await client.listOrdersByReceipt(payment.receipt);
            const matched = Array.isArray(lookup?.items)
                ? lookup.items.find((o) => o.receipt === payment.receipt && Number(o.amount) === payment.amountInMinorUnits)
                : null;
            if (matched?.id) {
                payment.providerOrderId = matched.id;
                await payment.save();
            } else {
                const session = await mongoose.startSession();
                try {
                    await session.withTransaction(async () => {
                        if (payment.reservationId) {
                            await releaseReservationTransactional({
                                reservationId: payment.reservationId,
                                targetStatus: "expired",
                                reason: "expired_without_provider_order",
                                session,
                            });
                        }
                        await Payment.updateOne(
                            { _id: payment._id, status: { $nin: [...CAPTURED_OR_LATER] } },
                            { $set: { status: "expired", safeFailureReason: "Payment expired before order creation." } },
                            { session }
                        );
                    });
                } finally {
                    await session.endSession();
                }
                return { action: "expired_released", paymentId: payment._id.toString() };
            }
        } catch (err) {
            await Payment.updateOne(
                { _id: payment._id },
                { $set: { status: "reconciliation_required", reconciliationReason: redactPaymentError(err) } }
            );
            return { action: "reconciliation_required", paymentId: payment._id.toString() };
        }
    }

    let items = [];
    try {
        const res = await client.fetchOrderPayments(payment.providerOrderId);
        items = Array.isArray(res?.items) ? res.items : [];
    } catch (err) {
        await Payment.updateOne(
            { _id: payment._id, status: { $nin: [...CAPTURED_OR_LATER] } },
            { $set: { status: "reconciliation_required", reconciliationReason: redactPaymentError(err) } }
        );
        return { action: "reconciliation_required", paymentId: payment._id.toString() };
    }

    const captured = items.find((p) => String(p.status).toLowerCase() === "captured");
    if (captured) {
        const finalized = await finalizeCapturedPayment({ paymentId: payment._id, providerPayment: captured, source: reason });
        return { action: finalized.reconciliationRequired ? "late_capture_flagged" : "finalized", paymentId: payment._id.toString() };
    }

    const authorized = items.find((p) => String(p.status).toLowerCase() === "authorized");
    if (authorized) {
        await Payment.updateOne(
            { _id: payment._id, status: { $nin: [...CAPTURED_OR_LATER] } },
            { $set: { status: "authorized", providerPaymentId: authorized.id } }
        );
        return { action: "still_authorized", paymentId: payment._id.toString() };
    }

    const session = await mongoose.startSession();
    try {
        await session.withTransaction(async () => {
            if (payment.reservationId) {
                await releaseReservationTransactional({
                    reservationId: payment.reservationId,
                    targetStatus: "expired",
                    reason: "reservation_ttl_expired_unpaid",
                    session,
                });
            }
            await Payment.updateOne(
                { _id: payment._id, status: { $nin: [...CAPTURED_OR_LATER] }, orderId: null },
                { $set: { status: "expired", safeFailureReason: "Payment session expired without capture." } },
                { session }
            );
        });
    } finally {
        await session.endSession();
    }
    return { action: "expired_released", paymentId: payment._id.toString() };
}

async function reconcileExpiredReservations({ client, limit = 25 }) {
    const expired = await InventoryReservation.find({ status: "active", expiresAt: { $lte: new Date() } })
        .sort({ expiresAt: 1 })
        .limit(Math.min(Math.max(Number(limit) || 25, 1), 100))
        .lean();

    const results = [];
    for (const r of expired) {
        results.push(await reconcilePaymentById({ paymentId: r.paymentId, client, reason: "expiry_reconciliation" }));
    }
    return { checked: expired.length, results };
}

module.exports = {
    reconcilePaymentById,
    reconcileExpiredReservations,
};
