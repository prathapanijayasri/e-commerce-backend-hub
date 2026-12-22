const mongoose = require("mongoose");
const Payment = require("../../models/Payment");
const Order = require("../../models/Order");
const User = require("../../models/User");
const { AppError } = require("../../middleware/errorHandler");
const { recordAuditLog } = require("../admin/auditService");
const { redactPaymentError } = require("./razorpayClient");

/**
 * Admin-only, strictly Test Mode refund workflow.
 * Never refunds live payments, legacy orders, or demo_unpaid orders.
 * Keeps refund status completely separate from order fulfillment and inventory restocking.
 */
async function initiateTestRefund({ paymentId, amountInMinorUnits, reason = "", refundKey, actor, requestId = "", client }) {
    if (!actor || !actor.id) {
        throw new AppError(401, "Authentication required.", "AUTH_REQUIRED");
    }
    // Live DB role check
    const liveAdmin = await User.findById(actor.id).select("role").lean();
    if (!liveAdmin || liveAdmin.role !== "admin") {
        throw new AppError(403, "Admin privileges required for test refunds.", "ADMIN_REQUIRED");
    }
    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        throw new AppError(404, "Payment not found.", "PAYMENT_NOT_FOUND");
    }

    // STEP 1 (Transaction): atomically validate remaining balance (including pending/reconciling refunds)
    // and persist refund intent before any external provider call.
    const session = await mongoose.startSession();
    let payment = null;
    let idempotentResult = null;
    let requested = null;
    let previousRefundedTotal = 0;

    try {
        await session.withTransaction(async () => {
            const doc = await Payment.findById(paymentId).session(session);
            if (!doc) throw new AppError(404, "Payment not found.", "PAYMENT_NOT_FOUND");
            if (doc.mode !== "test") {
                throw new AppError(403, "Only Test Mode payments may be refunded.", "LIVE_REFUND_FORBIDDEN");
            }
            if (!doc.providerPaymentId || !["captured", "partially_refunded", "refund_pending"].includes(doc.status)) {
                throw new AppError(409, "Only captured Test Mode payments are eligible for refund.", "REFUND_NOT_ELIGIBLE");
            }

            // Idempotent replay check (including payload conflict detection)
            const existingRefund = (doc.refunds || []).find((r) => r.refundKey === refundKey);
            if (existingRefund) {
                if (amountInMinorUnits !== undefined && Number(amountInMinorUnits) !== existingRefund.amountInMinorUnits) {
                    throw new AppError(
                        409,
                        "Refund idempotency key was already used with a different amount.",
                        "IDEMPOTENCY_CONFLICT"
                    );
                }
                idempotentResult = {
                    idempotentReplay: true,
                    refund: existingRefund.toObject ? existingRefund.toObject() : existingRefund,
                    paymentStatus: doc.status,
                    refundStatus: doc.refundStatus,
                };
                return;
            }

            previousRefundedTotal = doc.refundedAmountInMinorUnits || 0;
            const committedPending = (doc.refunds || [])
                .filter((r) => r.status === "pending" || r.status === "reconciliation_required")
                .reduce((sum, r) => sum + (Number(r.amountInMinorUnits) || 0), 0);

            const remaining = doc.amountInMinorUnits - previousRefundedTotal - committedPending;
            requested = amountInMinorUnits === undefined ? remaining : Number(amountInMinorUnits);
            if (!Number.isSafeInteger(requested) || requested <= 0) {
                throw new AppError(400, "Refund amount must be a positive integer in paise.", "INVALID_REFUND_AMOUNT");
            }
            if (requested > remaining) {
                throw new AppError(
                    409,
                    `Refund amount (${requested} paise) exceeds remaining refundable amount (${remaining} paise).`,
                    "REFUND_EXCEEDS_REMAINING"
                );
            }

            doc.refunds.push({
                refundKey,
                amountInMinorUnits: requested,
                status: "pending",
                reason: String(reason || "").slice(0, 240),
                actorId: actor.id,
                createdAt: new Date(),
            });
            doc.status = "refund_pending";
            doc.refundStatus = "pending";
            // Touching a version-controlled doc forces MongoDB write-conflict retry on concurrent refunds
            await doc.save({ session });

            if (doc.orderId) {
                await Order.updateOne(
                    { _id: doc.orderId },
                    { $set: { paymentStatus: "test_refund_pending" } },
                    { session }
                );
            }
            payment = doc;
        });
    } finally {
        await session.endSession();
    }

    if (idempotentResult) {
        return idempotentResult;
    }

    // STEP 2: Call mocked/test provider outside DB transaction
    let providerRefund;
    try {
        providerRefund = await client.createRefund({
            providerPaymentId: payment.providerPaymentId,
            amountInMinorUnits: requested,
            notes: { mode: "test", refundKey },
        });
    } catch (err) {
        const safe = redactPaymentError(err, "Test refund request failed or timed out.");
        await Payment.updateOne(
            { _id: payment._id, "refunds.refundKey": refundKey },
            { $set: { "refunds.$.status": "reconciliation_required", reconciliationReason: safe } }
        );
        throw new AppError(502, safe, "REFUND_RECONCILIATION_REQUIRED");
    }

    // STEP 3: Atomically increment refundedAmountInMinorUnits so concurrent processed refunds never clobber
    const updatedDoc = await Payment.findOneAndUpdate(
        { _id: payment._id, "refunds.refundKey": refundKey, "refunds.status": "pending" },
        {
            $inc: { refundedAmountInMinorUnits: requested },
            $set: {
                "refunds.$.status": "processed",
                "refunds.$.providerRefundId": providerRefund?.id || null,
                "refunds.$.processedAt": new Date(),
            },
        },
        { returnDocument: "after" }
    );

    const newRefundedTotal = updatedDoc ? updatedDoc.refundedAmountInMinorUnits : previousRefundedTotal + requested;
    const isFull = newRefundedTotal >= payment.amountInMinorUnits;
    const nextPaymentStatus = isFull ? "refunded" : "partially_refunded";
    const nextOrderPaymentStatus = isFull ? "test_refunded" : "test_partially_refunded";

    await Payment.updateOne(
        { _id: payment._id },
        {
            $set: {
                status: nextPaymentStatus,
                refundStatus: isFull ? "refunded" : "partially_refunded",
            },
            $push: {
                statusHistory: {
                    status: nextPaymentStatus,
                    source: "admin_test_refund",
                    note: `Simulated test refund of ₹${requested / 100}.`,
                    changedAt: new Date(),
                },
            },
        }
    );

    if (payment.orderId) {
        await Order.updateOne({ _id: payment.orderId }, { $set: { paymentStatus: nextOrderPaymentStatus } });
    }

    await recordAuditLog({
        administratorId: actor.id,
        action: "payment.test_refund_processed",
        entityType: "payment",
        entityId: payment._id.toString(),
        before: { refundedAmountInMinorUnits: previousRefundedTotal },
        after: { refundedAmountInMinorUnits: newRefundedTotal, refundStatus: isFull ? "refunded" : "partially_refunded" },
        reason: String(reason || "Admin Test Mode refund").slice(0, 240),
        requestId,
    }).catch(() => {});

    return {
        idempotentReplay: false,
        paymentId: payment._id.toString(),
        refundedAmountInMinorUnits: newRefundedTotal,
        paymentStatus: nextPaymentStatus,
        refundStatus: isFull ? "refunded" : "partially_refunded",
        providerRefundId: providerRefund?.id || null,
    };
}

module.exports = {
    initiateTestRefund,
};
