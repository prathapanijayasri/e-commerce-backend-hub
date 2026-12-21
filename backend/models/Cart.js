const mongoose = require("mongoose");

const cartItemSchema = new mongoose.Schema(
    {
        productCode: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            maxlength: 64,
        },
        quantity: {
            type: Number,
            required: true,
            min: [1, "Quantity must be at least 1."],
            max: [20, "Quantity cannot exceed 20 per product."],
            validate: {
                validator: Number.isInteger,
                message: "Quantity must be an integer.",
            },
        },
    },
    { _id: false }
);

const cartSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
        },
        items: {
            type: [cartItemSchema],
            default: [],
        },
        // Client-generated keys preventing duplicate guest-cart merges on network retries
        mergedGuestIds: {
            type: [String],
            default: [],
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("Cart", cartSchema);
