const express = require("express");
const { z } = require("zod");

const Product = require("../models/Product");
const { verifyToken, requireAdmin } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
    listProducts,
    getProductByIdentifier,
    getProductDocumentByIdentifier,
    serializeProduct,
    resolveProductCode,
} = require("../services/productService");
const { adjustProductStock } = require("../services/inventoryService");

const router = express.Router();

const createProductSchema = z
    .object({
        productCode: z
            .string()
            .trim()
            .toLowerCase()
            .min(2)
            .max(64)
            .regex(/^[a-z0-9-]+$/, "productCode may only contain lowercase letters, numbers, and hyphens.")
            .optional(),
        name: z.string({ required_error: "Product name is required." }).trim().min(2).max(100),
        description: z.string({ required_error: "Description is required." }).trim().min(1).max(500),
        category: z.string({ required_error: "Category is required." }).trim().min(1).max(60),
        priceInMinorUnits: z.number().int().nonnegative().max(10000000).optional(),
        price: z.number().finite().nonnegative().max(100000).optional(),
        image: z.string({ required_error: "Image URL is required." }).trim().min(1).max(500),
        stock: z.number().int().nonnegative().max(100000).optional().default(0),
        demoStock: z.number().int().nonnegative().max(100000).optional().default(0),
        lowStockThreshold: z.number().int().nonnegative().max(10000).optional().default(5),
        isAvailable: z.boolean().optional().default(true),
        ingredients: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
        allergens: z.string().trim().max(300).optional().default("unknown"),
        dietary: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
        temperature: z.enum(["hot", "cold", "unknown"]).optional().default("unknown"),
        flavorProfile: z.array(z.string().trim().min(1).max(40)).max(10).optional().default([]),
        caffeineLevel: z.enum(["none", "low", "medium", "high", "unknown"]).optional().default("unknown"),
    })
    .refine((data) => data.priceInMinorUnits !== undefined || data.price !== undefined, {
        message: "Either priceInMinorUnits or price is required.",
    });

const updateProductSchema = z.object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().min(1).max(500).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    priceInMinorUnits: z.number().int().nonnegative().max(10000000).optional(),
    price: z.number().finite().nonnegative().max(100000).optional(),
    image: z.string().trim().min(1).max(500).optional(),
    lowStockThreshold: z.number().int().nonnegative().max(10000).optional(),
    isAvailable: z.boolean().optional(),
    status: z.enum(["active", "archived"]).optional(),
    ingredients: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    allergens: z.string().trim().max(300).optional(),
    dietary: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    temperature: z.enum(["hot", "cold", "unknown"]).optional(),
    flavorProfile: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    caffeineLevel: z.enum(["none", "low", "medium", "high", "unknown"]).optional(),
});

const adjustStockSchema = z.object({
    delta: z
        .number({ required_error: "delta is required." })
        .int("delta must be an integer.")
        .refine((n) => n !== 0, "delta must be non-zero.")
        .refine((n) => Math.abs(n) <= 10000, "delta exceeds maximum allowed adjustment."),
    inventoryPool: z.enum(["merchant", "demo"]).optional().default("merchant"),
    reason: z.enum(["admin_restock", "admin_adjustment"]).optional().default("admin_adjustment"),
});

const listQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
    category: z.string().trim().max(60).optional(),
    minPrice: z.coerce.number().finite().nonnegative().max(100000).optional(),
    maxPrice: z.coerce.number().finite().nonnegative().max(100000).optional(),
    available: z.enum(["true", "false"]).optional(),
    sort: z.enum(["price_asc", "price_desc", "name_asc", "name_desc", "newest"]).optional().default("name_asc"),
    page: z.coerce.number().int().min(1).max(1000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

// GET /api/products — public database-backed catalog with filtering & pagination
router.get("/", async (req, res, next) => {
    try {
        const parsed = listQuerySchema.safeParse(req.query);
        if (!parsed.success) {
            return res.status(400).json({
                message: parsed.error.issues[0]?.message || "Invalid query parameters.",
                code: "INVALID_QUERY",
            });
        }

        const q = parsed.data;
        if (q.minPrice !== undefined && q.maxPrice !== undefined && q.minPrice > q.maxPrice) {
            return res.status(400).json({
                message: "minPrice cannot be greater than maxPrice.",
                code: "INVALID_QUERY",
            });
        }

        const result = await listProducts({
            search: q.search,
            category: q.category,
            minPrice: q.minPrice,
            maxPrice: q.maxPrice,
            available: q.available === undefined ? undefined : q.available === "true",
            sort: q.sort,
            page: q.page,
            limit: q.limit,
            includeArchived: false,
        });

        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
});

// GET /api/products/:identifier — retrieve single active product by productCode or _id
router.get("/:identifier", async (req, res, next) => {
    try {
        const product = await getProductByIdentifier(req.params.identifier, { includeArchived: false });
        if (!product) {
            return res.status(404).json({
                message: "Product not found.",
                code: "PRODUCT_NOT_FOUND",
            });
        }
        return res.status(200).json(product);
    } catch (err) {
        return next(err);
    }
});

// POST /api/products — admin-only product creation with explicit field allow-list
router.post("/", verifyToken, requireAdmin, validateBody(createProductSchema), async (req, res, next) => {
    try {
        const data = req.body;
        const priceInMinorUnits =
            data.priceInMinorUnits !== undefined
                ? data.priceInMinorUnits
                : Math.round(data.price * 100);

        const productCode = data.productCode ? resolveProductCode(data.productCode) : undefined;

        const product = await Product.create({
            ...(productCode ? { productCode } : {}),
            name: data.name,
            description: data.description,
            category: data.category,
            priceInMinorUnits,
            currency: "INR",
            image: data.image,
            stock: data.stock,
            demoStock: data.demoStock,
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

        return res.status(201).json(serializeProduct(product.toObject()));
    } catch (err) {
        return next(err);
    }
});

// PATCH /api/products/:identifier — admin-only metadata update or archive (status: "archived")
router.patch("/:identifier", verifyToken, requireAdmin, validateBody(updateProductSchema), async (req, res, next) => {
    try {
        const existing = await getProductDocumentByIdentifier(req.params.identifier, { includeArchived: true });
        if (!existing) {
            return res.status(404).json({
                message: "Product not found.",
                code: "PRODUCT_NOT_FOUND",
            });
        }

        const data = req.body;
        const updates = {};

        const directFields = [
            "name",
            "description",
            "category",
            "image",
            "lowStockThreshold",
            "isAvailable",
            "status",
            "ingredients",
            "allergens",
            "dietary",
            "temperature",
            "flavorProfile",
            "caffeineLevel",
        ];

        for (const field of directFields) {
            if (data[field] !== undefined) {
                updates[field] = data[field];
            }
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

        return res.status(200).json(serializeProduct(updated));
    } catch (err) {
        return next(err);
    }
});

// PATCH /api/products/:identifier/stock — admin-only atomic stock adjustment + audit movement
router.patch("/:identifier/stock", verifyToken, requireAdmin, validateBody(adjustStockSchema), async (req, res, next) => {
    try {
        const result = await adjustProductStock({
            identifier: req.params.identifier,
            delta: req.body.delta,
            inventoryPool: req.body.inventoryPool,
            reason: req.body.reason,
            actorId: req.user.id,
        });

        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
