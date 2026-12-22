const crypto = require("crypto");
const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");

const Product = require("../models/Product");
const InventoryMovement = require("../models/InventoryMovement");
const { verifyToken, requireAdmin } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const { AppError } = require("../middleware/errorHandler");
const {
    listProducts,
    getProductDocumentByIdentifier,
    serializeProduct,
    resolveProductCode,
} = require("../services/productService");
const { getDashboardOverview, BUSINESS_TIMEZONE } = require("../services/admin/dashboardService");
const {
    listAdminOrders,
    getAdminOrderById,
    updateOrderStatus,
} = require("../services/admin/orderManagementService");
const { listCustomers, getCustomerDetails } = require("../services/admin/customerManagementService");
const { getAnalytics } = require("../services/admin/analyticsService");
const { recordAuditLog, listAuditLogs } = require("../services/admin/auditService");
const { createAdminAnalystRoutes } = require("./adminAnalystRoutes");
const Payment = require("../models/Payment");
const { serializePayment } = require("../services/payments/paymentOrderService");
const { reconcilePaymentById } = require("../services/payments/paymentReconciliationService");
const { initiateTestRefund } = require("../services/payments/paymentRefundService");
const { RazorpayTestClient } = require("../services/payments/razorpayClient");

const router = express.Router();

// Enforce no-store caching and strict DB-backed admin authorization on ALL /api/admin routes
router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    req.adminRequestId = req.header("X-Request-Id")?.trim() || `adm-${crypto.randomBytes(6).toString("hex")}`;
    return next();
});

router.use(verifyToken, (req, res, next) => {
    if (req.user && req.user.role !== "admin") {
        console.warn("[SECURITY] Denied admin access attempt", {
            userId: req.user.id,
            path: req.originalUrl,
            method: req.method,
        });
    }
    return requireAdmin(req, res, next);
});

const safeImageSchema = z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(
        (v) => v.startsWith("/") || v.startsWith("https://") || v.startsWith("http://"),
        "Image must be a relative asset path or http(s) URL."
    );

const dateRangeQuerySchema = z.object({
    range: z.enum(["today", "7d", "30d", "custom"]).optional().default("30d"),
    startDate: z.string().trim().max(40).optional(),
    endDate: z.string().trim().max(40).optional(),
});

const createProductSchema = z
    .object({
        productCode: z
            .string({ required_error: "productCode is required." })
            .trim()
            .toLowerCase()
            .min(2)
            .max(64)
            .regex(/^[a-z0-9-]+$/, "productCode may only contain lowercase letters, numbers, and hyphens."),
        name: z.string().trim().min(2).max(100),
        description: z.string().trim().min(1).max(500),
        category: z.string().trim().min(1).max(60),
        priceInMinorUnits: z.number().int().nonnegative().max(10000000).optional(),
        price: z.number().finite().nonnegative().max(100000).optional(),
        image: safeImageSchema,
        lowStockThreshold: z.number().int().nonnegative().max(10000).optional().default(5),
        isAvailable: z.boolean().optional().default(true),
        ingredients: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
        allergens: z.string().trim().max(300).optional().default("unknown"),
        dietary: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
        temperature: z.enum(["hot", "cold", "unknown"]).optional().default("unknown"),
        flavorProfile: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
        caffeineLevel: z.enum(["none", "low", "medium", "high", "unknown"]).optional().default("unknown"),
    })
    .refine((d) => d.priceInMinorUnits !== undefined || d.price !== undefined, {
        message: "Either priceInMinorUnits or price is required.",
    });

const updateProductSchema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().min(1).max(500).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    priceInMinorUnits: z.number().int().nonnegative().max(10000000).optional(),
    price: z.number().finite().nonnegative().max(100000).optional(),
    image: safeImageSchema.optional(),
    lowStockThreshold: z.number().int().nonnegative().max(10000).optional(),
    isAvailable: z.boolean().optional(),
    ingredients: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    allergens: z.string().trim().max(300).optional(),
    dietary: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    temperature: z.enum(["hot", "cold", "unknown"]).optional(),
    flavorProfile: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    caffeineLevel: z.enum(["none", "low", "medium", "high", "unknown"]).optional(),
    reason: z.string().trim().max(300).optional(),
});

const archiveProductSchema = z.object({
    archived: z.boolean().optional().default(true),
    reason: z.string().trim().max(300).optional().default(""),
});

const stockAdjustmentSchema = z.object({
    productCode: z.string().trim().min(1).max(64),
    inventoryPool: z.enum(["merchant", "demo"]),
    mode: z.enum(["increase", "decrease", "set"]),
    quantity: z.number().int().nonnegative().max(100000),
    reason: z.string().trim().min(2, "Adjustment reason is required.").max(300),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
});

const orderStatusSchema = z.object({
    status: z.enum(["placed", "confirmed", "preparing", "ready_for_pickup", "completed", "cancelled"]),
    note: z.string().trim().max(300).optional().default(""),
    expectedStatusVersion: z.number().int().min(1).optional(),
});

// GET /api/admin/me — current administrator summary (no secrets or env vars)
router.get("/me", (req, res) => {
    return res.status(200).json({
        administrator: {
            id: req.user.id,
            name: req.user.name,
            email: req.user.email,
            role: req.user.role,
        },
        businessTimezone: BUSINESS_TIMEZONE,
        version: "1.0.0",
    });
});

// GET /api/admin/dashboard
router.get("/dashboard", async (req, res, next) => {
    try {
        const parsed = dateRangeQuerySchema.safeParse(req.query);
        if (!parsed.success) {
            return res.status(400).json({ message: "Invalid date range.", code: "INVALID_QUERY" });
        }
        const data = await getDashboardOverview(parsed.data);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/products
router.get("/products", async (req, res, next) => {
    try {
        const statusParam = String(req.query.status || "all");
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
        const search = req.query.search ? String(req.query.search).trim().slice(0, 100) : undefined;
        const category = req.query.category ? String(req.query.category).trim().slice(0, 60) : undefined;
        const sort = ["name_asc", "name_desc", "price_asc", "price_desc", "newest"].includes(req.query.sort)
            ? req.query.sort
            : "name_asc";

        const result = await listProducts({
            search,
            category,
            sort,
            page,
            limit,
            includeArchived: statusParam !== "active",
        });

        let items = result.items;
        if (statusParam === "archived") {
            items = items.filter((p) => p.status === "archived");
        } else if (statusParam === "active") {
            items = items.filter((p) => p.status === "active");
        }
        // Exclude legacy non-canonical items from coffee admin table unless explicitly requested
        if (req.query.includeLegacy !== "true") {
            items = items.filter((p) => Boolean(p.productCode));
        }
        if (req.query.stockFilter === "low") {
            items = items.filter((p) => p.demoStock > 0 && p.demoStock <= p.lowStockThreshold);
        } else if (req.query.stockFilter === "out") {
            items = items.filter((p) => p.demoStock === 0);
        }
        if (req.query.available === "true") {
            items = items.filter((p) => p.isAvailable);
        } else if (req.query.available === "false") {
            items = items.filter((p) => !p.isAvailable);
        }

        return res.status(200).json({ items, pagination: result.pagination });
    } catch (err) {
        return next(err);
    }
});

// POST /api/admin/products
router.post("/products", validateBody(createProductSchema), async (req, res, next) => {
    try {
        const data = req.body;
        const productCode = resolveProductCode(data.productCode);
        const existing = await Product.findOne({ productCode }).lean();
        if (existing) {
            return res.status(409).json({
                message: `Product code "${productCode}" already exists.`,
                code: "DUPLICATE_PRODUCT_CODE",
            });
        }

        const priceInMinorUnits =
            data.priceInMinorUnits !== undefined ? data.priceInMinorUnits : Math.round(data.price * 100);

        const product = await Product.create({
            productCode,
            name: data.name,
            description: data.description,
            category: data.category,
            priceInMinorUnits,
            currency: "INR",
            image: data.image,
            stock: 0,
            demoStock: 0,
            lowStockThreshold: data.lowStockThreshold,
            isAvailable: data.isAvailable,
            status: "active",
            ingredients: data.ingredients,
            allergens: data.allergens,
            dietary: data.dietary,
            temperature: data.temperature,
            flavorProfile: data.flavorProfile,
            caffeineLevel: data.caffeineLevel,
        });

        const serialized = serializeProduct(product.toObject());
        await recordAuditLog({
            administratorId: req.user.id,
            action: "product.created",
            entityType: "product",
            entityId: productCode,
            before: null,
            after: { name: serialized.name, priceInMinorUnits: serialized.priceInMinorUnits, category: serialized.category },
            reason: "Admin product creation",
            requestId: req.adminRequestId,
        });

        return res.status(201).json(serialized);
    } catch (err) {
        return next(err);
    }
});

// PATCH /api/admin/products/:id — preserves stable productCode (never renamed)
router.patch("/products/:id", validateBody(updateProductSchema), async (req, res, next) => {
    try {
        const existing = await getProductDocumentByIdentifier(req.params.id, { includeArchived: true });
        if (!existing) {
            return res.status(404).json({ message: "Product not found.", code: "PRODUCT_NOT_FOUND" });
        }

        const data = req.body;
        const updates = {};
        const allowList = [
            "name", "description", "category", "image", "lowStockThreshold",
            "isAvailable", "ingredients", "allergens", "dietary",
            "temperature", "flavorProfile", "caffeineLevel",
        ];
        for (const field of allowList) {
            if (data[field] !== undefined) updates[field] = data[field];
        }
        if (data.priceInMinorUnits !== undefined) {
            updates.priceInMinorUnits = data.priceInMinorUnits;
        } else if (data.price !== undefined) {
            updates.priceInMinorUnits = Math.round(data.price * 100);
        }

        const updated = await Product.findByIdAndUpdate(
            existing._id,
            { $set: updates },
            { returnDocument: "after", runValidators: true }
        ).lean();

        await recordAuditLog({
            administratorId: req.user.id,
            action: "product.updated",
            entityType: "product",
            entityId: existing.productCode || existing._id.toString(),
            before: {
                name: existing.name,
                priceInMinorUnits: existing.priceInMinorUnits,
                isAvailable: existing.isAvailable,
            },
            after: {
                name: updated.name,
                priceInMinorUnits: updated.priceInMinorUnits,
                isAvailable: updated.isAvailable,
            },
            reason: data.reason || "Admin product update",
            requestId: req.adminRequestId,
        });

        return res.status(200).json(serializeProduct(updated));
    } catch (err) {
        return next(err);
    }
});

// PATCH /api/admin/products/:id/archive — soft archive or restore
router.patch("/products/:id/archive", validateBody(archiveProductSchema), async (req, res, next) => {
    try {
        const existing = await getProductDocumentByIdentifier(req.params.id, { includeArchived: true });
        if (!existing) {
            return res.status(404).json({ message: "Product not found.", code: "PRODUCT_NOT_FOUND" });
        }

        const nextStatus = req.body.archived ? "archived" : "active";
        const updated = await Product.findByIdAndUpdate(
            existing._id,
            { $set: { status: nextStatus } },
            { returnDocument: "after" }
        ).lean();

        await recordAuditLog({
            administratorId: req.user.id,
            action: req.body.archived ? "product.archived" : "product.restored",
            entityType: "product",
            entityId: existing.productCode || existing._id.toString(),
            before: { status: existing.status },
            after: { status: updated.status },
            reason: req.body.reason || "",
            requestId: req.adminRequestId,
        });

        return res.status(200).json(serializeProduct(updated));
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/inventory
router.get("/inventory", async (req, res, next) => {
    try {
        const docs = await Product.find({
            productCode: { $exists: true, $type: "string", $ne: "" },
        })
            .sort({ name: 1 })
            .select("productCode name category stock demoStock lowStockThreshold isAvailable status updatedAt")
            .lean();

        return res.status(200).json({
            items: docs.map((p) => ({
                id: p.productCode,
                productCode: p.productCode,
                name: p.name,
                category: p.category,
                merchantStock: p.stock ?? 0,
                demoStock: p.demoStock ?? 0,
                lowStockThreshold: p.lowStockThreshold ?? 5,
                isAvailable: Boolean(p.isAvailable) && p.status === "active",
                status: p.status,
                updatedAt: p.updatedAt,
            })),
        });
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/inventory/movements
router.get("/inventory/movements", async (req, res, next) => {
    try {
        const filter = {};
        if (req.query.productCode) filter.productCode = String(req.query.productCode).trim().toLowerCase();
        if (req.query.inventoryPool === "merchant" || req.query.inventoryPool === "demo") {
            filter.inventoryPool = req.query.inventoryPool;
        }
        const page = Math.max(Number(req.query.page) || 1, 1);
        const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
        const skip = (page - 1) * limit;

        const [items, total] = await Promise.all([
            InventoryMovement.find(filter)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .populate("actorId", "name email")
                .lean(),
            InventoryMovement.countDocuments(filter),
        ]);

        return res.status(200).json({
            items: items.map((m) => ({
                _id: m._id.toString(),
                productCode: m.productCode,
                inventoryPool: m.inventoryPool,
                quantityChange: m.quantityChange,
                previousStock: m.previousStock,
                newStock: m.newStock,
                reason: m.reason,
                note: m.note || "",
                actor: m.actorId ? { id: m.actorId._id?.toString(), name: m.actorId.name } : null,
                createdAt: m.createdAt,
            })),
            pagination: { page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) },
        });
    } catch (err) {
        return next(err);
    }
});

// POST /api/admin/inventory/adjustments — transactional, idempotent stock adjustment + audit log
router.post("/inventory/adjustments", validateBody(stockAdjustmentSchema), async (req, res, next) => {
    const { productCode, inventoryPool, mode, quantity, reason } = req.body;
    const idempotencyKey = req.header("Idempotency-Key")?.trim() || req.body.idempotencyKey || undefined;
    const poolField = inventoryPool === "merchant" ? "stock" : "demoStock";
    const resolvedCode = resolveProductCode(productCode);

    if (idempotencyKey) {
        const existingMove = await InventoryMovement.findOne({ idempotencyKey }).lean();
        if (existingMove) {
            return res.status(200).json({
                replayed: true,
                productCode: existingMove.productCode,
                inventoryPool: existingMove.inventoryPool,
                previousStock: existingMove.previousStock,
                newStock: existingMove.newStock,
                quantityChange: existingMove.quantityChange,
            });
        }
    }

    const session = await mongoose.startSession();
    try {
        let result = null;
        await session.withTransaction(async () => {
            const product = await Product.findOne({ productCode: resolvedCode }).session(session);
            if (!product) {
                throw new AppError(404, `Product not found: ${productCode}`, "PRODUCT_NOT_FOUND");
            }

            const previousStock = product[poolField] ?? 0;
            let newStock = previousStock;
            if (mode === "increase") {
                if (quantity === 0) throw new AppError(400, "Increase quantity must be positive.", "INVALID_QUANTITY");
                newStock = previousStock + quantity;
            } else if (mode === "decrease") {
                if (quantity === 0) throw new AppError(400, "Decrease quantity must be positive.", "INVALID_QUANTITY");
                newStock = previousStock - quantity;
            } else {
                newStock = quantity;
            }

            if (newStock < 0) {
                throw new AppError(
                    409,
                    `Adjustment would result in negative ${inventoryPool} stock (${newStock}). Available: ${previousStock}.`,
                    "INSUFFICIENT_STOCK"
                );
            }

            const delta = newStock - previousStock;
            product[poolField] = newStock;
            await product.save({ session });

            await InventoryMovement.create(
                [
                    {
                        productId: product._id,
                        productCode: product.productCode,
                        inventoryPool,
                        quantityChange: delta,
                        previousStock,
                        newStock,
                        reason: mode === "increase" ? "admin_restock" : "admin_adjustment",
                        actorId: req.user.id,
                        note: reason,
                        ...(idempotencyKey ? { idempotencyKey } : {}),
                    },
                ],
                { session }
            );

            await recordAuditLog({
                administratorId: req.user.id,
                action: "inventory.adjusted",
                entityType: "inventory",
                entityId: product.productCode,
                before: { [poolField]: previousStock, inventoryPool },
                after: { [poolField]: newStock, delta, inventoryPool },
                reason,
                requestId: req.adminRequestId,
                session,
            });

            result = {
                replayed: false,
                productCode: product.productCode,
                inventoryPool,
                previousStock,
                newStock,
                quantityChange: delta,
            };
        });

        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    } finally {
        await session.endSession();
    }
});

// GET /api/admin/orders
router.get("/orders", async (req, res, next) => {
    try {
        const result = await listAdminOrders({
            search: req.query.search ? String(req.query.search).trim().slice(0, 100) : undefined,
            status: req.query.status ? String(req.query.status) : undefined,
            paymentStatus: req.query.paymentStatus ? String(req.query.paymentStatus) : undefined,
            orderType: req.query.orderType ? String(req.query.orderType) : undefined,
            startDate: req.query.startDate ? String(req.query.startDate) : undefined,
            endDate: req.query.endDate ? String(req.query.endDate) : undefined,
            sort: req.query.sort ? String(req.query.sort) : undefined,
            page: req.query.page,
            limit: req.query.limit,
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/orders/:id
router.get("/orders/:id", async (req, res, next) => {
    try {
        const order = await getAdminOrderById(req.params.id);
        return res.status(200).json(order);
    } catch (err) {
        return next(err);
    }
});

// PATCH /api/admin/orders/:id/status
router.patch("/orders/:id/status", validateBody(orderStatusSchema), async (req, res, next) => {
    try {
        const updated = await updateOrderStatus({
            orderId: req.params.id,
            nextStatus: req.body.status,
            note: req.body.note,
            actorId: req.user.id,
            requestId: req.adminRequestId,
            expectedStatusVersion: req.body.expectedStatusVersion,
        });
        return res.status(200).json(updated);
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/customers
router.get("/customers", async (req, res, next) => {
    try {
        const result = await listCustomers({
            search: req.query.search ? String(req.query.search).trim().slice(0, 100) : undefined,
            startDate: req.query.startDate ? String(req.query.startDate) : undefined,
            endDate: req.query.endDate ? String(req.query.endDate) : undefined,
            sort: req.query.sort ? String(req.query.sort) : undefined,
            page: req.query.page,
            limit: req.query.limit,
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/customers/:id
router.get("/customers/:id", async (req, res, next) => {
    try {
        const customer = await getCustomerDetails(req.params.id);
        return res.status(200).json(customer);
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/analytics
router.get("/analytics", async (req, res, next) => {
    try {
        const parsed = dateRangeQuerySchema.safeParse(req.query);
        if (!parsed.success) {
            return res.status(400).json({ message: "Invalid date range.", code: "INVALID_QUERY" });
        }
        const data = await getAnalytics(parsed.data);
        return res.status(200).json(data);
    } catch (err) {
        return next(err);
    }
});

// GET /api/admin/audit-logs (read-only, append-only)
router.get("/audit-logs", async (req, res, next) => {
    try {
        const result = await listAuditLogs({
            action: req.query.action ? String(req.query.action) : undefined,
            entityType: req.query.entityType ? String(req.query.entityType) : undefined,
            search: req.query.search ? String(req.query.search).trim().slice(0, 100) : undefined,
            startDate: req.query.startDate ? String(req.query.startDate) : undefined,
            endDate: req.query.endDate ? String(req.query.endDate) : undefined,
            page: req.query.page,
            limit: req.query.limit,
        });
        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
});

const testRefundSchema = z.object({
    amountInMinorUnits: z.number().int().positive().optional(),
    reason: z.string().trim().max(240).optional().default(""),
    refundKey: z.string().trim().min(4).max(128).optional(),
    confirmTestRefund: z.literal(true),
});

function attachAdminPaymentRoutes(targetRouter, { paymentClient } = {}) {
    const client = paymentClient || new RazorpayTestClient();

    targetRouter.get("/payments", async (req, res, next) => {
        try {
            const filter = {};
            if (req.query.status && req.query.status !== "all") {
                filter.status = String(req.query.status);
            }
            const page = Math.max(Number(req.query.page) || 1, 1);
            const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
            const skip = (page - 1) * limit;

            const [docs, total, agg] = await Promise.all([
                Payment.find(filter)
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .populate("orderId", "orderNumber status")
                    .populate("reservationId", "status expiresAt")
                    .lean(),
                Payment.countDocuments(filter),
                Payment.aggregate([
                    {
                        $group: {
                            _id: null,
                            attempts: { $sum: 1 },
                            capturedCount: {
                                $sum: {
                                    $cond: [
                                        { $in: ["$status", ["captured", "refund_pending", "partially_refunded", "refunded"]] },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            failedCount: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
                            capturedMinor: {
                                $sum: {
                                    $cond: [
                                        { $in: ["$status", ["captured", "refund_pending", "partially_refunded", "refunded"]] },
                                        "$amountInMinorUnits",
                                        0,
                                    ],
                                },
                            },
                            refundedMinor: { $sum: { $ifNull: ["$refundedAmountInMinorUnits", 0] } },
                        },
                    },
                ]),
            ]);

            const s = agg[0] || { attempts: 0, capturedCount: 0, failedCount: 0, capturedMinor: 0, refundedMinor: 0 };
            return res.status(200).json({
                summary: {
                    attempts: s.attempts,
                    capturedCount: s.capturedCount,
                    failedCount: s.failedCount,
                    simulatedCapturedValue: s.capturedMinor / 100,
                    simulatedRefundedValue: s.refundedMinor / 100,
                    netSimulatedValue: (s.capturedMinor - s.refundedMinor) / 100,
                    verifiedRealPaidRevenue: 0,
                },
                items: docs.map((d) => ({
                    ...serializePayment(d, d.orderId && typeof d.orderId === "object" ? d.orderId : null),
                    reservationStatus:
                        d.reservationId && typeof d.reservationId === "object" ? d.reservationId.status : null,
                })),
                pagination: { page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) },
            });
        } catch (err) {
            return next(err);
        }
    });

    targetRouter.post("/payments/:id/reconcile", async (req, res, next) => {
        try {
            const outcome = await reconcilePaymentById({
                paymentId: req.params.id,
                client,
                reason: "admin_reconcile",
            });
            return res.status(200).json(outcome);
        } catch (err) {
            return next(err);
        }
    });

    targetRouter.post("/payments/:id/refund", validateBody(testRefundSchema), async (req, res, next) => {
        try {
            const refundKey =
                req.header("Idempotency-Key")?.trim() ||
                req.body.refundKey ||
                `ref-${crypto.randomBytes(6).toString("hex")}`;
            const outcome = await initiateTestRefund({
                paymentId: req.params.id,
                amountInMinorUnits: req.body.amountInMinorUnits,
                reason: req.body.reason,
                refundKey,
                actor: req.user,
                requestId: req.adminRequestId,
                client,
            });
            return res.status(outcome.idempotentReplay ? 200 : 201).json(outcome);
        } catch (err) {
            return next(err);
        }
    });
}

// Phase 9 — Read-only AI Business Analyst & CSV Export routes
router.use(createAdminAnalystRoutes());
attachAdminPaymentRoutes(router);

function createAdminRoutes(options = {}) {
    if (!options.analystAiClient && !options.paymentClient) return router;
    const customRouter = express.Router();
    customRouter.use((req, res, next) => {
        res.set("Cache-Control", "private, no-store");
        req.adminRequestId = req.header("X-Request-Id")?.trim() || `adm-${crypto.randomBytes(6).toString("hex")}`;
        return next();
    });
    customRouter.use(verifyToken, requireAdmin);
    if (options.analystAiClient) {
        customRouter.use(createAdminAnalystRoutes({ analystAiClient: options.analystAiClient }));
    }
    if (options.paymentClient) {
        attachAdminPaymentRoutes(customRouter, { paymentClient: options.paymentClient });
    }
    customRouter.use(router);
    return customRouter;
}

router.createAdminRoutes = createAdminRoutes;
module.exports = router;
