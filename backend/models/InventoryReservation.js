const mongoose = require("mongoose");

const reservationItemSchema = new mongoose.Schema(
    {
        productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
        productCode: { type: String, required: true, trim: true, lowercase: true },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
    },
    { _id: false }
);

const inventoryReservationSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        paymentId: { type: mongoose.Schema.Types.ObjectId, ref: "Payment", required: true },
        idempotencyKey: { type: String, required: true, trim: true, maxlength: 128 },
        inventoryPool: { type: String, enum: ["demo"], default: "demo", required: true },
        items: {
            type: [reservationItemSchema],
            required: true,
            validate: { validator: (a) => Array.isArray(a) && a.length > 0, message: "Reservation must have items." },
        },
        totalQuantity: { type: Number, required: true, min: 1 },
        status: {
            type: String,
            enum: ["active", "consumed", "released", "expired", "reconciliation_required"],
            default: "active",
            required: true,
        },
        expiresAt: { type: Date, required: true },
        consumedAt: { type: Date, default: null },
        releasedAt: { type: Date, default: null },
        releaseReason: { type: String, trim: true, default: null, maxlength: 240 },
    },
    { timestamps: true }
);

// NOTE: No MongoDB TTL index — TTL deletion cannot safely restore demoStock.
inventoryReservationSchema.index({ paymentId: 1 }, { unique: true });
inventoryReservationSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
inventoryReservationSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model("InventoryReservation", inventoryReservationSchema);
