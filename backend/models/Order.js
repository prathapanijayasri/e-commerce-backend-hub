const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: true,
        },
        productCode: {
            type: String,
            trim: true,
            lowercase: true,
        },
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
        },
        name: {
            type: String,
            required: true,
        },
        quantity: {
            type: Number,
            required: true,
            min: 1,
        },
        unitPriceInMinorUnits: {
            type: Number,
            min: 0,
        },
        price: {
            type: Number,
            required: true,
            min: 0,
        },
        lineTotalInMinorUnits: {
            type: Number,
            min: 0,
        },
        lineTotal: {
            type: Number,
            min: 0,
        },
    },
    { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
    {
        status: {
            type: String,
            required: true,
        },
        changedAt: {
            type: Date,
            default: Date.now,
        },
        note: {
            type: String,
            default: "",
        },
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { _id: false }
);

const orderSchema = new mongoose.Schema(
    {
        orderNumber: {
            type: String,
            trim: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        idempotencyKey: {
            type: String,
            trim: true,
            maxlength: 128,
        },
        items: {
            type: [orderItemSchema],
            required: true,
            validate: {
                validator: (arr) => Array.isArray(arr) && arr.length > 0,
                message: "Order must contain at least one item.",
            },
        },
        total: {
            type: Number,
            required: true,
            min: 0,
        },
        totalInMinorUnits: {
            type: Number,
            min: 0,
        },
        currency: {
            type: String,
            enum: ["INR"],
            default: "INR",
        },
        paymentStatus: {
            type: String,
            enum: [
                "demo_unpaid",
                "pending",
                "paid",
                "test_paid",
                "test_refund_pending",
                "test_partially_refunded",
                "test_refunded",
                "failed",
            ],
            default: "demo_unpaid",
        },
        paymentMode: {
            type: String,
            enum: ["demo", "test", "live", null],
            default: null,
        },
        paymentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Payment",
            default: null,
        },
        providerOrderId: {
            type: String,
            trim: true,
            default: null,
        },
        providerPaymentId: {
            type: String,
            trim: true,
            default: null,
        },
        inventoryPool: {
            type: String,
            enum: ["merchant", "demo"],
            default: "demo",
        },
        status: {
            type: String,
            enum: ["placed", "confirmed", "preparing", "ready_for_pickup", "completed", "cancelled"],
            default: "placed",
        },
        statusVersion: {
            type: Number,
            default: 1,
            min: 1,
        },
        restockedAt: {
            type: Date,
            default: null,
        },
        statusHistory: {
            type: [statusHistorySchema],
            default: [],
        },
    },
    { timestamps: true }
);

// Per-user order history sorted newest-first
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });

// Unique order number for new orders (sparse preserves historical orders)
orderSchema.index({ orderNumber: 1 }, { unique: true, sparse: true });

// Idempotency key uniqueness scoped per user (sparse allows orders without a key)
orderSchema.index(
    { userId: 1, idempotencyKey: 1 },
    { unique: true, sparse: true }
);

// Prevent one provider payment from finalizing multiple commerce orders
orderSchema.index(
    { providerPaymentId: 1 },
    { unique: true, partialFilterExpression: { providerPaymentId: { $type: "string" } } }
);

module.exports = mongoose.model("Order", orderSchema);
