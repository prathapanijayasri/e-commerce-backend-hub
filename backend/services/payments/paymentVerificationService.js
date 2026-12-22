const crypto = require("crypto");
const mongoose = require("mongoose");
const Payment = require("../../models/Payment");
const Order = require("../../models/Order");
const Cart = require("../../models/Cart");
const InventoryReservation = require("../../models/InventoryReservation");
const { AppError } = require("../../middleware/errorHandler");
const { consumeReservationTransactional } = require("./inventoryReservationService");
const { emitOrderStatusUpdated } = require("../../realtime/orderEvents");

const CAPTURED_OR_LATER = new Set(["captured", "refund_pending", "partially_refunded", "refunded"]);

function generateOrderNumber() {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    return `SS-${datePart}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function isCapturedOrLater(status) {
    return CAPTURED_OR_LATER.has(status);
}

/**
 * Safely decrements only purchased quantities from customer cart; preserves unrelated items.
 */
async function reconcileCartQuantities({ userId, snapshotItems, session }) {
    const cart = await Cart.findOne({ userId }).session(session);
    if (!cart || !Array.isArray(cart.items) || cart.items.length === 0) return;

    const qtyMap = new Map(snapshotItems.map((i) => [i.productCode, i.quantity]));
    const remaining = [];
    for (const ci of cart.items) {
        const bought = qtyMap.get(ci.productCode) || 0;
        if (bought <= 0) {
            remaining.push(ci);
        } else if (ci.quantity - bought > 0) {
            ci.quantity -= bought;
            remaining.push(ci);
        }
    }
    cart.items = remaining;
    await cart.save({ session });
}

/**
 * Single authoritative order finalization transaction shared by:
 * - POST /api/payments/verify
 * - POST /api/payments/webhook/razorpay
 * - reconciliation service
 */
async function finalizeCapturedPayment({ paymentId, providerPayment, source = "verify_callback" }) {
    if (!providerPayment || typeof providerPayment !== "object") {
        throw new AppError(400, "Provider payment details are missing.", "INVALID_PROVIDER_PAYMENT");
    }

    const providerPaymentId = String(providerPayment.id || "").trim();
    const providerOrderId = String(providerPayment.order_id || "").trim();
    const providerAmount = Number(providerPayment.amount);
    const providerCurrency = String(providerPayment.currency || "").toUpperCase();
    const providerStatus = String(providerPayment.status || "").toLowerCase();

    if (!providerPaymentId) {
        throw new AppError(400, "Provider payment ID is missing.", "INVALID_PROVIDER_PAYMENT");
    }

    const base = await Payment.findById(paymentId);
    if (!base) {
        throw new AppError(404, "Payment not found.", "PAYMENT_NOT_FOUND");
    }

    if (base.orderId && isCapturedOrLater(base.status)) {
        const existingOrder = await Order.findById(base.orderId).lean();
        return { alreadyFinalized: true, finalized: true, reconciliationRequired: false, payment: base.toObject(), order: existingOrder };
    }

    if (!base.providerOrderId || providerOrderId !== base.providerOrderId) {
        throw new AppError(400, "Provider order ID mismatch.", "PROVIDER_ORDER_MISMATCH");
    }
    if (!Number.isSafeInteger(providerAmount) || providerAmount !== base.amountInMinorUnits) {
        throw new AppError(400, "Captured amount mismatch.", "PAYMENT_AMOUNT_MISMATCH");
    }
    if (providerCurrency !== base.currency) {
        throw new AppError(400, "Captured currency mismatch.", "PAYMENT_CURRENCY_MISMATCH");
    }

    if (providerStatus !== "captured") {
        const nextStatus = providerStatus === "authorized" ? "authorized" : "reconciliation_required";
        if (!isCapturedOrLater(base.status)) {
            await Payment.updateOne(
                { _id: base._id, status: { $nin: [...CAPTURED_OR_LATER] } },
                {
                    $set: { status: nextStatus, providerPaymentId, verifiedAt: new Date() },
                    $push: {
                        statusHistory: {
                            status: nextStatus,
                            source,
                            note: `Provider status "${providerStatus}" (awaiting capture).`,
                            changedAt: new Date(),
                        },
                    },
                }
            );
        }
        const refreshed = await Payment.findById(base._id).lean();
        return {
            alreadyFinalized: false,
            finalized: false,
            reconciliationRequired: nextStatus === "reconciliation_required",
            payment: refreshed,
            order: null,
        };
    }

    const session = await mongoose.startSession();
    let result = null;
    let eventPayload = null;

    try {
        await session.withTransaction(async () => {
            const payment = await Payment.findById(paymentId).session(session);
            if (!payment) throw new AppError(404, "Payment not found.", "PAYMENT_NOT_FOUND");

            if (payment.orderId && isCapturedOrLater(payment.status)) {
                const existingOrder = await Order.findById(payment.orderId).session(session).lean();
                result = { alreadyFinalized: true, finalized: true, reconciliationRequired: false, payment: payment.toObject(), order: existingOrder };
                return;
            }

            const existingByPayId = await Order.findOne({ providerPaymentId }).session(session).lean();
            if (existingByPayId) {
                result = { alreadyFinalized: true, finalized: true, reconciliationRequired: false, payment: payment.toObject(), order: existingByPayId };
                return;
            }

            const now = new Date();
            const reservation = payment.reservationId
                ? await InventoryReservation.findById(payment.reservationId).session(session)
                : null;

            // Late capture after expiry/release — NEVER silently oversell!
            if (!reservation || reservation.status !== "active") {
                payment.status = "reconciliation_required";
                payment.providerPaymentId = providerPaymentId;
                payment.capturedAt = payment.capturedAt || now;
                payment.verifiedAt = now;
                payment.reconciliationReason =
                    "Test payment captured after reservation expired or was released. Manual review or test refund required.";
                payment.statusHistory.push({
                    status: "reconciliation_required",
                    source,
                    note: "Late capture with inactive reservation; no order created.",
                    changedAt: now,
                });
                await payment.save({ session });

                if (reservation && reservation.status !== "consumed") {
                    reservation.status = "reconciliation_required";
                    await reservation.save({ session });
                }

                result = { alreadyFinalized: false, finalized: false, reconciliationRequired: true, payment: payment.toObject(), order: null };
                return;
            }

            const orderNumber = generateOrderNumber();
            const [createdOrder] = await Order.create(
                [
                    {
                        orderNumber,
                        userId: payment.userId,
                        idempotencyKey: `rzp-test-${payment._id.toString()}`,
                        items: payment.snapshotItems,
                        total: payment.amountInMinorUnits / 100,
                        totalInMinorUnits: payment.amountInMinorUnits,
                        currency: "INR",
                        paymentStatus: "test_paid",
                        paymentMode: "test",
                        paymentId: payment._id,
                        providerOrderId: payment.providerOrderId,
                        providerPaymentId,
                        inventoryPool: "demo",
                        status: "placed",
                        statusVersion: 1,
                        statusHistory: [
                            {
                                status: "placed",
                                changedAt: now,
                                note: "Razorpay Test Mode — simulated payment captured (no real money charged).",
                            },
                        ],
                    },
                ],
                { session }
            );

            await consumeReservationTransactional({
                reservationId: reservation._id,
                orderId: createdOrder._id,
                actorId: payment.userId,
                session,
            });

            await reconcileCartQuantities({
                userId: payment.userId,
                snapshotItems: payment.snapshotItems,
                session,
            });

            payment.status = "captured";
            payment.orderId = createdOrder._id;
            payment.providerPaymentId = providerPaymentId;
            payment.verifiedAt = now;
            payment.capturedAt = payment.capturedAt || now;
            payment.finalizedAt = now;
            payment.failureCategory = null;
            payment.safeFailureReason = null;
            payment.reconciliationReason = null;
            payment.statusHistory.push({
                status: "captured",
                source,
                note: `Verified simulated capture; finalized order ${orderNumber}.`,
                changedAt: now,
            });
            await payment.save({ session });

            eventPayload = {
                orderId: createdOrder._id.toString(),
                orderNumber: createdOrder.orderNumber,
                previousStatus: null,
                status: "placed",
                statusVersion: 1,
                occurredAt: now.toISOString(),
            };

            result = {
                alreadyFinalized: false,
                finalized: true,
                reconciliationRequired: false,
                payment: payment.toObject(),
                order: createdOrder.toObject(),
            };
        });
    } catch (err) {
        if (err && err.code === 11000) {
            const refreshed = await Payment.findById(paymentId).lean();
            if (refreshed?.orderId) {
                const existingOrder = await Order.findById(refreshed.orderId).lean();
                return { alreadyFinalized: true, finalized: true, reconciliationRequired: false, payment: refreshed, order: existingOrder };
            }
        }
        throw err;
    } finally {
        await session.endSession();
    }

    if (eventPayload) {
        emitOrderStatusUpdated(eventPayload);
    }

    return result;
}

module.exports = {
    CAPTURED_OR_LATER,
    isCapturedOrLater,
    finalizeCapturedPayment,
};
