const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");

const Order = require("../models/Order");
const Cart = require("../models/Cart");
const { verifyToken } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const { getProductsByCodes, resolveProductCode } = require("../services/productService");
const { deductOrderInventoryTransactional } = require("../services/inventoryService");
const { getOrderTrackingSnapshot } = require("../services/orderTrackingService");

const router = express.Router();

const MAX_QUANTITY_PER_ITEM = 20;
const MAX_LINE_ITEMS = 50;

// Validate only product IDs, quantities, and optional expectedTotal for price-change detection.
// Any client-submitted item price/name or total used for charging is strictly ignored.
const createOrderSchema = z.object({
    items: z
        .array(
            z.object({
                id: z
                    .string({ required_error: "Product ID is required." })
                    .trim()
                    .min(1, "Product ID cannot be empty.")
                    .max(64, "Invalid product ID."),
                quantity: z
                    .number({ required_error: "Quantity is required." })
                    .int("Quantity must be a whole number.")
                    .min(1, "Quantity must be at least 1.")
                    .max(MAX_QUANTITY_PER_ITEM, `Quantity cannot exceed ${MAX_QUANTITY_PER_ITEM} per item.`),
            })
        )
        .min(1, "Order must contain at least one item.")
        .max(MAX_LINE_ITEMS, `Order cannot contain more than ${MAX_LINE_ITEMS} line items.`),
    expectedTotalInMinorUnits: z.number().int().nonnegative().optional(),
    idempotencyKey: z.string().trim().min(1).max(128).optional(),
    clearCartOnSuccess: z.boolean().optional().default(true),
});

function generateOrderNumber() {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `SS-${datePart}-${randomPart}`;
}

/**
 * POST /api/orders
 *
 * Uses MongoDB products as the authoritative source of prices & availability,
 * calculates totals in integer minor units (paise), supports idempotency keys,
 * detects price changes since checkout load, and atomically deducts DEMO
 * inventory + creates the order + clears purchased cart items inside a
 * MongoDB transaction.
 *
 * Demo mode rule: Demo orders ALWAYS record paymentStatus: "demo_unpaid" and
 * deduct from product.demoStock so real merchant stock is never reduced.
 */
router.post("/", verifyToken, validateBody(createOrderSchema), async (req, res, next) => {
    const headerIdempotencyKey = req.header("Idempotency-Key")?.trim();
    const idempotencyKey = headerIdempotencyKey || req.body.idempotencyKey || undefined;
    const inventoryPool = "demo";

    try {
        // 1. Idempotency check (return existing order without double-charging / double-deducting)
        if (idempotencyKey) {
            const existingOrder = await Order.findOne({
                userId: req.user.id,
                idempotencyKey,
            }).lean();
            if (existingOrder) {
                return res.status(200).json({
                    message: "Order already processed (idempotent replay).",
                    idempotentReplay: true,
                    order: existingOrder,
                });
            }
        }

        // 2. Consolidate duplicate lines by canonical productCode
        const qtyByCode = new Map();
        for (const requestedItem of req.body.items) {
            const code = resolveProductCode(requestedItem.id);
            if (!code) {
                return res.status(400).json({
                    message: `Unknown product ID: ${requestedItem.id}`,
                    code: "UNKNOWN_PRODUCT",
                });
            }
            const nextQty = (qtyByCode.get(code) || 0) + requestedItem.quantity;
            if (nextQty > MAX_QUANTITY_PER_ITEM) {
                return res.status(400).json({
                    message: `Quantity cannot exceed ${MAX_QUANTITY_PER_ITEM} per item.`,
                    code: "MAX_QUANTITY_EXCEEDED",
                });
            }
            qtyByCode.set(code, nextQty);
        }

        // 3. Retrieve authoritative products from MongoDB
        const productMap = await getProductsByCodes([...qtyByCode.keys()], { includeArchived: false });
        const snapshotItems = [];
        let totalInMinorUnits = 0;

        for (const [productCode, quantity] of qtyByCode.entries()) {
            const product = productMap.get(productCode);
            if (!product) {
                return res.status(400).json({
                    message: `Unknown or unavailable product: ${productCode}`,
                    code: "UNKNOWN_PRODUCT",
                });
            }
            if (!product.isAvailable) {
                return res.status(409).json({
                    message: `${product.name} is currently unavailable.`,
                    code: "PRODUCT_UNAVAILABLE",
                });
            }

            const unitPriceInMinorUnits = product.priceInMinorUnits;
            const lineTotalInMinorUnits = unitPriceInMinorUnits * quantity;
            totalInMinorUnits += lineTotalInMinorUnits;

            snapshotItems.push({
                id: product.productCode,
                productCode: product.productCode,
                productId: product._id,
                name: product.name,
                quantity,
                unitPriceInMinorUnits,
                price: unitPriceInMinorUnits / 100,
                lineTotalInMinorUnits,
                lineTotal: lineTotalInMinorUnits / 100,
            });
        }

        // 4. Price-change reconfirmation check
        if (
            req.body.expectedTotalInMinorUnits !== undefined &&
            req.body.expectedTotalInMinorUnits !== totalInMinorUnits
        ) {
            return res.status(409).json({
                message: "Product prices have changed since you opened checkout. Please review and reconfirm your total.",
                code: "PRICE_CHANGED",
                currentTotalInMinorUnits: totalInMinorUnits,
                currentTotal: totalInMinorUnits / 100,
                items: snapshotItems.map((i) => ({
                    id: i.productCode,
                    name: i.name,
                    quantity: i.quantity,
                    price: i.price,
                    unitPriceInMinorUnits: i.unitPriceInMinorUnits,
                })),
            });
        }

        const total = totalInMinorUnits / 100;

        // 5. Execute order creation, atomic demo stock deduction, and cart clearing in ONE transaction
        const session = await mongoose.startSession();
        let createdOrder = null;

        try {
            await session.withTransaction(async () => {
                const orderDoc = {
                    orderNumber: generateOrderNumber(),
                    userId: req.user.id,
                    ...(idempotencyKey ? { idempotencyKey } : {}),
                    items: snapshotItems,
                    total,
                    totalInMinorUnits,
                    currency: "INR",
                    paymentStatus: "demo_unpaid",
                    inventoryPool,
                    status: "placed",
                    statusVersion: 1,
                    statusHistory: [
                        {
                            status: "placed",
                            changedAt: new Date(),
                            note: "Demo order placed (no real payment processed).",
                        },
                    ],
                };

                const [saved] = await Order.create([orderDoc], { session });
                createdOrder = saved;

                // Deduct DEMO stock atomically (rolls back order if any item lacks stock)
                await deductOrderInventoryTransactional({
                    items: snapshotItems,
                    orderId: saved._id,
                    inventoryPool,
                    actorId: req.user.id,
                    session,
                });

                // Clear purchased items from user's persistent cart ONLY after order succeeds
                if (req.body.clearCartOnSuccess) {
                    const purchasedCodes = snapshotItems.map((i) => i.productCode);
                    await Cart.updateOne(
                        { userId: req.user.id },
                        { $pull: { items: { productCode: { $in: purchasedCodes } } } },
                        { session }
                    );
                }
            });
        } finally {
            await session.endSession();
        }

        return res.status(201).json({
            message: "Demo order placed successfully (no real payment processed).",
            order: createdOrder,
        });
    } catch (err) {
        // Handle duplicate idempotency race condition gracefully
        if (err && err.code === 11000 && idempotencyKey) {
            const existingOrder = await Order.findOne({
                userId: req.user.id,
                idempotencyKey,
            }).lean();
            if (existingOrder) {
                return res.status(200).json({
                    message: "Order already processed (idempotent replay).",
                    idempotentReplay: true,
                    order: existingOrder,
                });
            }
        }
        return next(err);
    }
});

// Get Logged-in User Orders — strictly scoped to req.user.id with bounded pagination
router.get("/my-orders", verifyToken, async (req, res, next) => {
    try {
        const rawLimit = Number.parseInt(String(req.query.limit || "50"), 10);
        const rawPage = Number.parseInt(String(req.query.page || "1"), 10);
        const limit = Number.isNaN(rawLimit) ? 50 : Math.min(Math.max(rawLimit, 1), 100);
        const page = Number.isNaN(rawPage) ? 1 : Math.max(rawPage, 1);
        const skip = (page - 1) * limit;

        const orders = await Order.find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        return res.status(200).json(orders);
    } catch (err) {
        return next(err);
    }
});

// GET /api/orders/:orderId/tracking — Authoritative, customer-safe order tracking snapshot
router.get("/:orderId/tracking", verifyToken, async (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    try {
        const snapshot = await getOrderTrackingSnapshot({
            orderId: req.params.orderId,
            user: req.user,
        });
        return res.status(200).json(snapshot);
    } catch (err) {
        return next(err);
    }
});

// GET /api/orders/:orderId — Alias returning the same minimal customer-safe order snapshot
router.get("/:orderId", verifyToken, async (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    try {
        const snapshot = await getOrderTrackingSnapshot({
            orderId: req.params.orderId,
            user: req.user,
        });
        return res.status(200).json(snapshot);
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
