const Product = require("../models/Product");
const InventoryMovement = require("../models/InventoryMovement");
const { AppError } = require("../middleware/errorHandler");
const { resolveProductCode } = require("./productService");

function getPoolField(inventoryPool) {
    return inventoryPool === "merchant" ? "stock" : "demoStock";
}

/**
 * Atomically adjusts stock for a single product (admin restock / adjustment).
 * Conditional update prevents stock from ever dropping below zero.
 */
async function adjustProductStock({
    identifier,
    delta,
    inventoryPool = "merchant",
    reason = "admin_adjustment",
    actorId = null,
    orderId = null,
    session = null,
}) {
    if (!Number.isInteger(delta) || delta === 0) {
        throw new AppError(400, "Stock change must be a non-zero integer.", "INVALID_STOCK_DELTA");
    }

    const poolField = getPoolField(inventoryPool);
    const resolvedCode = resolveProductCode(identifier);
    const query = { productCode: resolvedCode };

    if (delta < 0) {
        query[poolField] = { $gte: Math.abs(delta) };
    }

    const options = { returnDocument: "before" };
    if (session) options.session = session;

    const previousDoc = await Product.findOneAndUpdate(
        query,
        { $inc: { [poolField]: delta } },
        options
    );

    if (!previousDoc) {
        const existing = await Product.findOne({ productCode: resolvedCode }).session(session || null).lean();
        if (!existing) {
            throw new AppError(404, `Product not found: ${identifier}`, "PRODUCT_NOT_FOUND");
        }
        throw new AppError(
            409,
            `Insufficient ${inventoryPool} stock for ${existing.name}. Available: ${existing[poolField] ?? 0}.`,
            "INSUFFICIENT_STOCK"
        );
    }

    const previousStock = previousDoc[poolField] ?? 0;
    const newStock = previousStock + delta;

    // Auto-sync availability for merchant pool when stock hits 0 or rises above 0
    if (inventoryPool === "merchant" && previousDoc.status === "active") {
        if (newStock === 0 && previousDoc.isAvailable && (previousDoc.demoStock ?? 0) === 0) {
            await Product.updateOne({ _id: previousDoc._id }, { $set: { isAvailable: false } }, session ? { session } : {});
        } else if (newStock > 0 && !previousDoc.isAvailable) {
            await Product.updateOne({ _id: previousDoc._id }, { $set: { isAvailable: true } }, session ? { session } : {});
        }
    }

    const movementPayload = {
        productId: previousDoc._id,
        productCode: previousDoc.productCode,
        inventoryPool,
        quantityChange: delta,
        previousStock,
        newStock,
        reason,
        orderId,
        actorId,
    };

    if (session) {
        await InventoryMovement.create([movementPayload], { session });
    } else {
        await InventoryMovement.create(movementPayload);
    }

    return {
        productCode: previousDoc.productCode,
        inventoryPool,
        previousStock,
        newStock,
        quantityChange: delta,
    };
}

/**
 * Atomically deducts stock for all items in an order INSIDE a MongoDB transaction.
 * If ANY item is archived, unavailable, or short on stock, an error is thrown
 * so the caller's transaction rolls back ALL deductions together.
 */
async function deductOrderInventoryTransactional({
    items,
    orderId,
    inventoryPool = "demo",
    actorId = null,
    session,
}) {
    if (!session) {
        throw new AppError(500, "Inventory deduction requires a MongoDB transaction session.", "TRANSACTION_REQUIRED");
    }

    const poolField = getPoolField(inventoryPool);
    const reason = inventoryPool === "merchant" ? "order_deduction" : "demo_order_deduction";
    const movements = [];

    for (const item of items) {
        const previousDoc = await Product.findOneAndUpdate(
            {
                productCode: item.productCode,
                status: "active",
                isAvailable: true,
                [poolField]: { $gte: item.quantity },
            },
            { $inc: { [poolField]: -item.quantity } },
            { returnDocument: "before", session }
        );

        if (!previousDoc) {
            const current = await Product.findOne({ productCode: item.productCode }).session(session).lean();
            if (!current || current.status === "archived") {
                throw new AppError(400, `Product is no longer available: ${item.productCode}`, "PRODUCT_UNAVAILABLE");
            }
            if (!current.isAvailable) {
                throw new AppError(409, `${current.name} is currently unavailable.`, "PRODUCT_UNAVAILABLE");
            }
            throw new AppError(
                409,
                `Insufficient ${inventoryPool === "demo" ? "demo " : ""}stock for ${current.name}. Available: ${current[poolField] ?? 0}, requested: ${item.quantity}.`,
                "INSUFFICIENT_STOCK"
            );
        }

        const previousStock = previousDoc[poolField] ?? 0;
        const newStock = previousStock - item.quantity;

        movements.push({
            productId: previousDoc._id,
            productCode: previousDoc.productCode,
            inventoryPool,
            quantityChange: -item.quantity,
            previousStock,
            newStock,
            reason,
            orderId,
            actorId,
        });
    }

    if (movements.length > 0) {
        await InventoryMovement.insertMany(movements, { session });
    }

    return movements;
}

module.exports = {
    adjustProductStock,
    deductOrderInventoryTransactional,
};
