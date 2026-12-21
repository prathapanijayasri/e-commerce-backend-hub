const mongoose = require("mongoose");

const inventoryMovementSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true,
        },
        productCode: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
        },
        inventoryPool: {
            type: String,
            enum: ["merchant", "demo"],
            required: true,
        },
        quantityChange: {
            type: Number,
            required: true,
            validate: {
                validator: Number.isInteger,
                message: "quantityChange must be an integer.",
            },
        },
        previousStock: {
            type: Number,
            required: true,
            min: 0,
        },
        newStock: {
            type: Number,
            required: true,
            min: 0,
        },
        reason: {
            type: String,
            enum: [
                "order_deduction",
                "demo_order_deduction",
                "admin_restock",
                "admin_adjustment",
                "migration_seed",
                "order_rollback",
            ],
            required: true,
        },
        orderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            default: null,
        },
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    { timestamps: true }
);

// Query movement history by product (newest first) and by order
inventoryMovementSchema.index({ productCode: 1, createdAt: -1 });
inventoryMovementSchema.index({ orderId: 1 });

module.exports = mongoose.model("InventoryMovement", inventoryMovementSchema);
