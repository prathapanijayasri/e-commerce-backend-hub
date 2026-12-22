const crypto = require("crypto");
const mongoose = require("mongoose");
const Payment = require("../../models/Payment");
const Order = require("../../models/Order");
const { getPaymentConfig, validatePaymentConfig } = require("../../config/paymentConfig");
const { AppError } = require("../../middleware/errorHandler");
const { getProductsByCodes, resolveProductCode } = require("../productService");
const { sha256Hex, redactPaymentError } = require("./razorpayClient");
const {
    reserveDemoStockTransactional,
    releaseReservationTransactional,
} = require("./inventoryReservationService");
const { finalizeCapturedPayment, isCapturedOrLater } = require("./paymentVerificationService");

const MAX_QUANTITY_PER_ITEM = 20;
const MAX_ACTIVE_PAYMENTS_PER_USER = 5;

function serializePayment(doc, orderDoc = null) {
    if (!doc) return null;
    return {
        paymentId: doc._id.toString(),
        orderId: doc.orderId ? doc.orderId.toString() : null,
        orderNumber: orderDoc?.orderNumber || null,
        provider: doc.provider,
        mode: doc.mode,
        currency: doc.currency,
        amountInMinorUnits: doc.amountInMinorUnits,
        amount: doc.amountInMinorUnits / 100,
        refundedAmountInMinorUnits: doc.refundedAmountInMinorUnits || 0,
        refundedAmount: (doc.refundedAmountInMinorUnits || 0) / 100,
        providerOrderId: doc.providerOrderId || null,
        providerPaymentId: doc.providerPaymentId || null,
        status: doc.status,
        refundStatus: doc.refundStatus || "none",
        failureCategory: doc.failureCategory || null,
        safeFailureReason: doc.safeFailureReason || null,
        reconciliationReason: doc.reconciliationReason || null,
        items: (doc.snapshotItems || []).map((i) => ({
            id: i.productCode,
            name: i.name,
            quantity: i.quantity,
            unitPriceInMinorUnits: i.unitPriceInMinorUnits,
            price: i.price,
            lineTotalInMinorUnits: i.lineTotalInMinorUnits,
            lineTotal: i.lineTotal,
        })),
        verifiedAt: doc.verifiedAt ? new Date(doc.verifiedAt).toISOString() : null,
        capturedAt: doc.capturedAt ? new Date(doc.capturedAt).toISOString() : null,
        finalizedAt: doc.finalizedAt ? new Date(doc.finalizedAt).toISOString() : null,
        createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
        updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    };
}

function hashPayload(items, expectedTotalInMinorUnits) {
    const norm = items.map((i) => `${i.productCode}:${i.quantity}`).sort().join("|");
    return sha256Hex(`${norm}|${expectedTotalInMinorUnits ?? ""}`);
}

async function createTestPaymentOrder({
    user,
    items,
    expectedTotalInMinorUnits,
    idempotencyKey,
    cartVersion = null,
    client,
    configOverride = null,
}) {
    const cfg = configOverride || getPaymentConfig();
    const status = validatePaymentConfig(cfg);
    if (!status.valid) {
        throw new AppError(503, status.errors[0] || "Razorpay Test Mode configuration is invalid.", "PAYMENT_CONFIG_INVALID");
    }
    if (!cfg.enabled) {
        throw new AppError(503, "Razorpay Test Mode is disabled.", "PAYMENTS_DISABLED");
    }

    const qtyByCode = new Map();
    for (const reqItem of items) {
        const code = resolveProductCode(reqItem.id);
        if (!code) throw new AppError(400, `Unknown product ID: ${reqItem.id}`, "UNKNOWN_PRODUCT");
        const nextQty = (qtyByCode.get(code) || 0) + reqItem.quantity;
        if (nextQty > MAX_QUANTITY_PER_ITEM) {
            throw new AppError(400, `Quantity cannot exceed ${MAX_QUANTITY_PER_ITEM} per item.`, "MAX_QUANTITY_EXCEEDED");
        }
        qtyByCode.set(code, nextQty);
    }

    const normalized = [...qtyByCode.entries()].map(([productCode, quantity]) => ({ productCode, quantity }));
    const requestHash = hashPayload(normalized, expectedTotalInMinorUnits);

    const existing = await Payment.findOne({ userId: user.id, idempotencyKey }).lean();
    if (existing) {
        if (existing.requestHash !== requestHash) {
            throw new AppError(409, "Idempotency key was already used with a different payload.", "IDEMPOTENCY_CONFLICT");
        }
        return {
            idempotentReplay: true,
            payment: serializePayment(existing),
            checkout: existing.providerOrderId
                ? {
                      keyId: client.getPublicKeyId(),
                      providerOrderId: existing.providerOrderId,
                      amountInMinorUnits: existing.amountInMinorUnits,
                      currency: "INR",
                      mode: "test",
                      name: "Sip & Soothe (Test Mode)",
                      description: "Test Mode — simulated payment only. No real money will be charged.",
                  }
                : null,
        };
    }

    const activeCount = await Payment.countDocuments({
        userId: user.id,
        status: { $in: ["initiated", "provider_order_created", "authorized"] },
    });
    if (activeCount >= MAX_ACTIVE_PAYMENTS_PER_USER) {
        throw new AppError(429, "Too many pending test payment attempts.", "TOO_MANY_PENDING_PAYMENTS");
    }

    const productMap = await getProductsByCodes([...qtyByCode.keys()], { includeArchived: false });
    const snapshotItems = [];
    let totalInMinorUnits = 0;

    for (const [productCode, quantity] of qtyByCode.entries()) {
        const product = productMap.get(productCode);
        if (!product) throw new AppError(400, `Unknown or inactive product: ${productCode}`, "UNKNOWN_PRODUCT");
        if (!product.isAvailable) throw new AppError(409, `${product.name} is unavailable.`, "PRODUCT_UNAVAILABLE");

        const unitMinor = product.priceInMinorUnits;
        if (!Number.isSafeInteger(unitMinor) || unitMinor <= 0) {
            throw new AppError(400, `Invalid price for ${product.name}.`, "INVALID_PRICE");
        }
        const lineMinor = unitMinor * quantity;
        if (!Number.isSafeInteger(lineMinor)) throw new AppError(400, "Amount overflow.", "INVALID_AMOUNT");
        totalInMinorUnits += lineMinor;

        snapshotItems.push({
            id: product.productCode,
            productCode: product.productCode,
            productId: product._id,
            name: product.name,
            quantity,
            unitPriceInMinorUnits: unitMinor,
            price: unitMinor / 100,
            lineTotalInMinorUnits: lineMinor,
            lineTotal: lineMinor / 100,
        });
    }

    if (!Number.isSafeInteger(totalInMinorUnits) || totalInMinorUnits < 100) {
        throw new AppError(400, "Amount must be at least ₹1.00 (100 paise).", "INVALID_AMOUNT");
    }

    if (expectedTotalInMinorUnits !== undefined && expectedTotalInMinorUnits !== totalInMinorUnits) {
        const err = new AppError(
            409,
            "Product prices changed since you opened checkout. Please review and reconfirm.",
            "PRICE_CHANGED"
        );
        err.details = { currentTotalInMinorUnits: totalInMinorUnits, currentTotal: totalInMinorUnits / 100 };
        throw err;
    }

    const receipt = `ss_test_${crypto.randomBytes(10).toString("hex")}`;

    // STEP 1 (Transaction): persist local payment intent + reserve demoStock (NO external API call inside TX!)
    const session = await mongoose.startSession();
    let paymentDoc;
    let reservationDoc;

    try {
        await session.withTransaction(async () => {
            const [created] = await Payment.create(
                [
                    {
                        userId: user.id,
                        provider: "razorpay",
                        mode: "test",
                        receipt,
                        amountInMinorUnits: totalInMinorUnits,
                        currency: "INR",
                        status: "initiated",
                        idempotencyKey,
                        requestHash,
                        cartSnapshotVersion: cartVersion,
                        snapshotItems,
                        statusHistory: [
                            { status: "initiated", source: "create_order", note: "Payment intent created and demo stock reserved.", changedAt: new Date() },
                        ],
                    },
                ],
                { session }
            );

            const reservation = await reserveDemoStockTransactional({
                userId: user.id,
                paymentId: created._id,
                idempotencyKey,
                items: snapshotItems,
                ttlMinutes: cfg.reservationTtlMinutes,
                session,
            });

            created.reservationId = reservation._id;
            await created.save({ session });
            paymentDoc = created;
            reservationDoc = reservation;
        });
    } catch (err) {
        if (err && err.code === 11000) {
            const replay = await Payment.findOne({ userId: user.id, idempotencyKey }).lean();
            if (replay && replay.requestHash === requestHash) {
                return {
                    idempotentReplay: true,
                    payment: serializePayment(replay),
                    checkout: replay.providerOrderId
                        ? {
                              keyId: client.getPublicKeyId(),
                              providerOrderId: replay.providerOrderId,
                              amountInMinorUnits: replay.amountInMinorUnits,
                              currency: "INR",
                              mode: "test",
                              name: "Sip & Soothe (Test Mode)",
                              description: "Test Mode — simulated payment only. No real money will be charged.",
                          }
                        : null,
                };
            }
            if (replay) throw new AppError(409, "Idempotency key conflict.", "IDEMPOTENCY_CONFLICT");
        }
        throw err;
    } finally {
        await session.endSession();
    }

    // STEP 2 (Outside TX): Create Razorpay Test Mode order
    let providerOrder = null;
    try {
        providerOrder = await client.createOrder({
            amountInMinorUnits: totalInMinorUnits,
            currency: "INR",
            receipt,
            notes: { mode: "test", app: "sip_and_soothe" },
        });
    } catch (err) {
        const statusCode = Number(err?.statusCode || err?.status || 0);
        const safeReason = redactPaymentError(err, "Unable to create Razorpay Test Mode order.");

        if (statusCode >= 400 && statusCode < 500) {
            const relSession = await mongoose.startSession();
            try {
                await relSession.withTransaction(async () => {
                    await releaseReservationTransactional({
                        reservationId: reservationDoc._id,
                        targetStatus: "released",
                        reason: "provider_rejected_order_creation",
                        actorId: user.id,
                        session: relSession,
                    });
                    await Payment.updateOne(
                        { _id: paymentDoc._id },
                        {
                            $set: { status: "failed", failureCategory: "PROVIDER_REJECTED", safeFailureReason: safeReason },
                            $push: { statusHistory: { status: "failed", source: "create_order", note: safeReason, changedAt: new Date() } },
                        },
                        { session: relSession }
                    );
                });
            } finally {
                await relSession.endSession();
            }
            throw new AppError(502, safeReason, "PROVIDER_ORDER_FAILED");
        }

        // Uncertain timeout -> lookup by receipt before giving up
        try {
            const lookup = await client.listOrdersByReceipt(receipt);
            const matched = Array.isArray(lookup?.items)
                ? lookup.items.find((o) => o.receipt === receipt && Number(o.amount) === totalInMinorUnits)
                : null;
            if (matched?.id) providerOrder = matched;
        } catch {
            // Leave for reconciliation
        }

        if (!providerOrder) {
            await Payment.updateOne(
                { _id: paymentDoc._id },
                {
                    $set: {
                        status: "reconciliation_required",
                        reconciliationReason: "Provider order creation outcome was uncertain.",
                    },
                    $push: {
                        statusHistory: { status: "reconciliation_required", source: "create_order", note: safeReason, changedAt: new Date() },
                    },
                }
            );
            throw new AppError(
                503,
                "We are verifying your payment session. Please do not pay again.",
                "RECONCILIATION_REQUIRED"
            );
        }
    }

    // STEP 3: Persist provider order ID
    let updated;
    try {
        updated = await Payment.findByIdAndUpdate(
            paymentDoc._id,
            {
                $set: { providerOrderId: providerOrder.id, status: "provider_order_created" },
                $push: { statusHistory: { status: "provider_order_created", source: "create_order", note: "Razorpay Test Mode order linked.", changedAt: new Date() } },
            },
            { returnDocument: "after" }
        ).lean();
    } catch (persistErr) {
        await Payment.updateOne(
            { _id: paymentDoc._id },
            {
                $set: {
                    status: "reconciliation_required",
                    reconciliationReason: `Provider order ${providerOrder.id} created but local save failed.`,
                },
            }
        ).catch(() => {});
        throw persistErr;
    }

    return {
        idempotentReplay: false,
        payment: serializePayment(updated),
        checkout: {
            keyId: client.getPublicKeyId(),
            providerOrderId: providerOrder.id,
            amountInMinorUnits: updated.amountInMinorUnits,
            currency: "INR",
            mode: "test",
            name: "Sip & Soothe (Test Mode)",
            description: "Test Mode — simulated payment only. No real money will be charged.",
            expiresAt: reservationDoc.expiresAt.toISOString(),
        },
    };
}

async function verifyPaymentCallback({ user, paymentId, razorpayOrderId, razorpayPaymentId, razorpaySignature, client }) {
    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        throw new AppError(404, "Payment not found.", "PAYMENT_NOT_FOUND");
    }

    const payment = await Payment.findOne({ _id: paymentId, userId: user.id }).lean();
    if (!payment) {
        throw new AppError(404, "Payment not found.", "PAYMENT_NOT_FOUND");
    }

    if (payment.orderId && isCapturedOrLater(payment.status)) {
        const order = await Order.findById(payment.orderId).lean();
        return {
            verified: true,
            alreadyFinalized: true,
            finalized: true,
            payment: serializePayment(payment, order),
            order: order ? { _id: order._id.toString(), orderNumber: order.orderNumber, status: order.status } : null,
        };
    }

    if (!payment.providerOrderId || razorpayOrderId !== payment.providerOrderId) {
        throw new AppError(400, "Provider order ID mismatch.", "PROVIDER_ORDER_MISMATCH");
    }

    if (!client.verifyPaymentSignature({ orderId: payment.providerOrderId, paymentId: razorpayPaymentId, signature: razorpaySignature })) {
        throw new AppError(400, "Invalid payment signature.", "INVALID_PAYMENT_SIGNATURE");
    }

    const providerPayment = await client.fetchPayment(razorpayPaymentId);
    const finalized = await finalizeCapturedPayment({
        paymentId: payment._id,
        providerPayment,
        source: "verify_callback",
    });

    return {
        verified: true,
        alreadyFinalized: finalized.alreadyFinalized,
        finalized: finalized.finalized,
        reconciliationRequired: finalized.reconciliationRequired,
        payment: serializePayment(finalized.payment, finalized.order),
        order: finalized.order
            ? { _id: finalized.order._id.toString(), orderNumber: finalized.order.orderNumber, status: finalized.order.status }
            : null,
    };
}

module.exports = {
    serializePayment,
    createTestPaymentOrder,
    verifyPaymentCallback,
};
