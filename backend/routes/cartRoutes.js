const express = require("express");
const { z } = require("zod");

const { verifyToken } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
    MAX_QUANTITY_PER_ITEM,
    getCartForUser,
    addCartItem,
    updateCartItemQuantity,
    removeCartItem,
    clearCart,
    mergeGuestCart,
} = require("../services/cartService");

const router = express.Router();

const addItemSchema = z
    .object({
        id: z.string().trim().min(1).max(64).optional(),
        productCode: z.string().trim().min(1).max(64).optional(),
        quantity: z
            .number()
            .int("Quantity must be a whole number.")
            .min(1, "Quantity must be at least 1.")
            .max(MAX_QUANTITY_PER_ITEM, `Quantity cannot exceed ${MAX_QUANTITY_PER_ITEM}.`)
            .optional()
            .default(1),
    })
    .refine((data) => Boolean(data.id || data.productCode), {
        message: "Product id or productCode is required.",
    });

const updateItemSchema = z.object({
    quantity: z
        .number({ required_error: "Quantity is required." })
        .int("Quantity must be a whole number.")
        .min(1, "Quantity must be at least 1.")
        .max(MAX_QUANTITY_PER_ITEM, `Quantity cannot exceed ${MAX_QUANTITY_PER_ITEM}.`),
});

const mergeSchema = z.object({
    items: z
        .array(
            z.object({
                id: z.string().trim().min(1).max(64),
                quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_ITEM),
            })
        )
        .max(50),
    mergeKey: z.string().trim().min(1).max(128).optional(),
});

// All cart endpoints require authentication and are strictly scoped to req.user.id
router.use(verifyToken);

// GET /api/cart
router.get("/", async (req, res, next) => {
    try {
        const cart = await getCartForUser(req.user.id);
        return res.status(200).json(cart);
    } catch (err) {
        return next(err);
    }
});

// POST /api/cart/items
router.post("/items", validateBody(addItemSchema), async (req, res, next) => {
    try {
        const code = req.body.productCode || req.body.id;
        const cart = await addCartItem(req.user.id, code, req.body.quantity);
        return res.status(200).json(cart);
    } catch (err) {
        return next(err);
    }
});

// POST /api/cart/merge — idempotent merge of guest localStorage cart on login
router.post("/merge", validateBody(mergeSchema), async (req, res, next) => {
    try {
        const cart = await mergeGuestCart(req.user.id, req.body.items, req.body.mergeKey);
        return res.status(200).json(cart);
    } catch (err) {
        return next(err);
    }
});

// PATCH /api/cart/items/:identifier
router.patch("/items/:identifier", validateBody(updateItemSchema), async (req, res, next) => {
    try {
        const cart = await updateCartItemQuantity(
            req.user.id,
            req.params.identifier,
            req.body.quantity
        );
        return res.status(200).json(cart);
    } catch (err) {
        return next(err);
    }
});

// DELETE /api/cart/items/:identifier
router.delete("/items/:identifier", async (req, res, next) => {
    try {
        const cart = await removeCartItem(req.user.id, req.params.identifier);
        return res.status(200).json(cart);
    } catch (err) {
        return next(err);
    }
});

// DELETE /api/cart
router.delete("/", async (req, res, next) => {
    try {
        const cart = await clearCart(req.user.id);
        return res.status(200).json(cart);
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
