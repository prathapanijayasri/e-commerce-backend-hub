const Product = require("../../models/Product");
const InventoryMovement = require("../../models/InventoryMovement");
const InventoryReservation = require("../../models/InventoryReservation");
const { AppError } = require("../../middleware/errorHandler");

/**
 * Reserves demoStock atomically inside a MongoDB transaction.
 * Real merchant stock (Product.stock) is NEVER modified.
 */
async function reserveDemoStockTransactional({
    userId,
    paymentId,
    idempotencyKey,
    items,
    ttlMinutes = 15,
    session,
}) {
    if (!session) {
        throw new AppError(500, "Reservation requires a MongoDB transaction session.", "TRANSACTION_REQUIRED");
    }

    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);
    const reservationItems = [];
    const movements = [];
    let totalQuantity = 0;

    for (const item of items) {
        const prev = await Product.findOneAndUpdate(
            {
                productCode: item.productCode,
                status: "active",
                isAvailable: true,
                demoStock: { $gte: item.quantity },
            },
            { $inc: { demoStock: -item.quantity } },
            { returnDocument: "before", session }
        );

        if (!prev) {
            const current = await Product.findOne({ productCode: item.productCode }).session(session).lean();
            if (!current || current.status === "archived" || !current.isAvailable) {
                throw new AppError(409, `${current?.name || item.productCode} is currently unavailable.`, "PRODUCT_UNAVAILABLE");
            }
            throw new AppError(
                409,
                `Insufficient demo stock for ${current.name}. Available: ${current.demoStock ?? 0}, requested: ${item.quantity}.`,
                "INSUFFICIENT_STOCK"
            );
        }

        const prevStock = prev.demoStock ?? 0;
        const newStock = prevStock - item.quantity;
        totalQuantity += item.quantity;

        reservationItems.push({
            productId: prev._id,
            productCode: prev.productCode,
            name: prev.name,
            quantity: item.quantity,
        });
        movements.push({
            productId: prev._id,
            productCode: prev.productCode,
            inventoryPool: "demo",
            quantityChange: -item.quantity,
            previousStock: prevStock,
            newStock,
            reason: "payment_reservation",
            actorId: userId,
            note: `Reserved for Razorpay Test Mode payment ${paymentId}`,
        });
    }

    const [reservation] = await InventoryReservation.create(
        [
            {
                userId,
                paymentId,
                idempotencyKey,
                inventoryPool: "demo",
                items: reservationItems,
                totalQuantity,
                status: "active",
                expiresAt,
            },
        ],
        { session }
    );

    if (movements.length > 0) {
        await InventoryMovement.insertMany(movements, { session });
    }

    return reservation;
}

/**
 * Consumes an active reservation EXACTLY ONCE during order finalization.
 * Does NOT decrement demoStock a second time.
 */
async function consumeReservationTransactional({ reservationId, orderId, actorId = null, session }) {
    const reservation = await InventoryReservation.findOneAndUpdate(
        { _id: reservationId, status: "active" },
        { $set: { status: "consumed", consumedAt: new Date() } },
        { returnDocument: "after", session }
    );
    if (!reservation) return null;

    const movements = [];
    for (const item of reservation.items) {
        const prod = await Product.findOne({ productCode: item.productCode }).session(session).lean();
        const cur = prod ? prod.demoStock ?? 0 : 0;
        movements.push({
            productId: item.productId,
            productCode: item.productCode,
            inventoryPool: "demo",
            quantityChange: 0,
            previousStock: cur,
            newStock: cur,
            reason: "payment_reservation_consumed",
            orderId,
            actorId,
            note: `Consumed test payment reservation ${reservation._id} (no second deduction)`,
        });
    }

    if (movements.length > 0) {
        await InventoryMovement.insertMany(movements, { session });
    }
    return reservation;
}

/**
 * Idempotently releases an active reservation back to demoStock inside a transaction.
 */
async function releaseReservationTransactional({
    reservationId,
    targetStatus = "released",
    reason = "payment_released",
    actorId = null,
    session,
}) {
    const finalStatus = targetStatus === "expired" ? "expired" : "released";
    const movementReason = finalStatus === "expired" ? "payment_reservation_expired" : "payment_reservation_release";

    const reservation = await InventoryReservation.findOneAndUpdate(
        { _id: reservationId, status: "active" },
        {
            $set: {
                status: finalStatus,
                releasedAt: new Date(),
                releaseReason: String(reason || "").slice(0, 240),
            },
        },
        { returnDocument: "after", session }
    );
    if (!reservation) return null;

    const movements = [];
    for (const item of reservation.items) {
        const prev = await Product.findOneAndUpdate(
            { productCode: item.productCode },
            { $inc: { demoStock: item.quantity } },
            { returnDocument: "before", session }
        );
        if (!prev) continue;
        const prevStock = prev.demoStock ?? 0;
        movements.push({
            productId: prev._id,
            productCode: prev.productCode,
            inventoryPool: "demo",
            quantityChange: item.quantity,
            previousStock: prevStock,
            newStock: prevStock + item.quantity,
            reason: movementReason,
            actorId,
            note: String(reason || "").slice(0, 240),
        });
    }

    if (movements.length > 0) {
        await InventoryMovement.insertMany(movements, { session });
    }
    return reservation;
}

module.exports = {
    reserveDemoStockTransactional,
    consumeReservationTransactional,
    releaseReservationTransactional,
};
