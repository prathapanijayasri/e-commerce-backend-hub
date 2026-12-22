const express = require("express");
const mongoose = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const { z } = require("zod");

const Payment = require("../models/Payment");
const Order = require("../models/Order");
const { verifyToken } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const { getPublicPaymentStatus } = require("../config/paymentConfig");
const { RazorpayTestClient } = require("../services/payments/razorpayClient");
const {
    serializePayment,
    createTestPaymentOrder,
    verifyPaymentCallback,
} = require("../services/payments/paymentOrderService");
const { reconcilePaymentById } = require("../services/payments/paymentReconciliationService");

const createOrderSchema = z.object({
    items: z
        .array(
            z.object({
                id: z.string().trim().min(1).max(64),
                quantity: z.number().int().min(1).max(20),
            })
        )
        .min(1)
        .max(50),
    expectedTotalInMinorUnits: z.number().int().positive().optional(),
    idempotencyKey: z.string().trim().min(4).max(128).optional(),
    cartVersion: z.string().trim().max(128).optional(),
});

const verifySchema = z.object({
    paymentId: z.string().trim().min(1).max(64),
    razorpay_order_id: z.string().trim().min(1).max(128),
    razorpay_payment_id: z.string().trim().min(1).max(128),
    razorpay_signature: z.string().trim().min(1).max(256),
});

function createPaymentRoutes({ paymentClient, paymentConfigOverride } = {}) {
    const router = express.Router();
    const client = paymentClient || new RazorpayTestClient(paymentConfigOverride || null);

    const paymentLimiter = rateLimit({
        windowMs: 60 * 1000,
        max: 25,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) =>
            res.status(429).json({ message: "Too many payment requests. Please wait shortly.", code: "RATE_LIMIT_EXCEEDED" }),
    });

    router.use((req, res, next) => {
        res.set("Cache-Control", "private, no-store");
        return next();
    });

    router.get("/config", (req, res) => {
        return res.status(200).json(getPublicPaymentStatus(paymentConfigOverride || null));
    });

    router.use(paymentLimiter);

    router.post("/create-order", verifyToken, validateBody(createOrderSchema), async (req, res, next) => {
        try {
            const idempotencyKey = req.header("Idempotency-Key")?.trim() || req.body.idempotencyKey;
            if (!idempotencyKey) {
                return res.status(400).json({ message: "Idempotency-Key header is required.", code: "IDEMPOTENCY_KEY_REQUIRED" });
            }
            const result = await createTestPaymentOrder({
                user: req.user,
                items: req.body.items,
                expectedTotalInMinorUnits: req.body.expectedTotalInMinorUnits,
                idempotencyKey,
                cartVersion: req.body.cartVersion || null,
                client,
                configOverride: paymentConfigOverride || null,
            });
            return res.status(result.idempotentReplay ? 200 : 201).json(result);
        } catch (err) {
            if (err?.code === "PRICE_CHANGED" && err.details) {
                return res.status(409).json({ message: err.message, code: err.code, ...err.details });
            }
            return next(err);
        }
    });

    router.post("/verify", verifyToken, validateBody(verifySchema), async (req, res, next) => {
        try {
            const result = await verifyPaymentCallback({
                user: req.user,
                paymentId: req.body.paymentId,
                razorpayOrderId: req.body.razorpay_order_id,
                razorpayPaymentId: req.body.razorpay_payment_id,
                razorpaySignature: req.body.razorpay_signature,
                client,
            });
            return res.status(200).json(result);
        } catch (err) {
            return next(err);
        }
    });

    router.get("/my-payments", verifyToken, async (req, res, next) => {
        try {
            const docs = await Payment.find({ userId: req.user.id })
                .sort({ createdAt: -1 })
                .limit(50)
                .populate("orderId", "orderNumber status")
                .lean();
            return res.status(200).json({
                items: docs.map((d) => serializePayment(d, d.orderId && typeof d.orderId === "object" ? d.orderId : null)),
            });
        } catch (err) {
            return next(err);
        }
    });

    router.get("/:paymentId/status", verifyToken, async (req, res, next) => {
        try {
            const { paymentId } = req.params;
            if (!mongoose.Types.ObjectId.isValid(paymentId)) {
                return res.status(404).json({ message: "Payment not found.", code: "PAYMENT_NOT_FOUND" });
            }
            const query = req.user.role === "admin" ? { _id: paymentId } : { _id: paymentId, userId: req.user.id };
            const doc = await Payment.findOne(query).lean();
            if (!doc) {
                return res.status(404).json({ message: "Payment not found.", code: "PAYMENT_NOT_FOUND" });
            }
            const order = doc.orderId ? await Order.findById(doc.orderId).lean() : null;
            return res.status(200).json({ payment: serializePayment(doc, order) });
        } catch (err) {
            return next(err);
        }
    });

    router.post("/:paymentId/reconcile", verifyToken, async (req, res, next) => {
        try {
            const { paymentId } = req.params;
            if (!mongoose.Types.ObjectId.isValid(paymentId)) {
                return res.status(404).json({ message: "Payment not found.", code: "PAYMENT_NOT_FOUND" });
            }
            const query = req.user.role === "admin" ? { _id: paymentId } : { _id: paymentId, userId: req.user.id };
            const owned = await Payment.findOne(query).select("_id").lean();
            if (!owned) {
                return res.status(404).json({ message: "Payment not found.", code: "PAYMENT_NOT_FOUND" });
            }
            const outcome = await reconcilePaymentById({
                paymentId: owned._id,
                client,
                reason: req.user.role === "admin" ? "admin_reconcile" : "customer_reconcile",
            });
            const updated = await Payment.findById(owned._id).lean();
            const order = updated?.orderId ? await Order.findById(updated.orderId).lean() : null;
            return res.status(200).json({ ...outcome, payment: serializePayment(updated, order) });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

module.exports = {
    createPaymentRoutes,
};
