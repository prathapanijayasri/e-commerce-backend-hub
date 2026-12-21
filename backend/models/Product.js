const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
    {
        // Stable slug identifier matching storefront IDs (sparse unique keeps legacy records valid)
        productCode: {
            type: String,
            trim: true,
            lowercase: true,
            maxlength: 64,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 100,
        },
        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500,
        },
        category: {
            type: String,
            required: true,
            trim: true,
            maxlength: 60,
        },
        // Authoritative price stored in integer minor currency units (paise): ₹250 = 25000
        priceInMinorUnits: {
            type: Number,
            required: true,
            min: [0, "Price cannot be negative."],
            validate: {
                validator: Number.isInteger,
                message: "priceInMinorUnits must be an integer (paise).",
            },
        },
        currency: {
            type: String,
            enum: ["INR"],
            default: "INR",
        },
        // Stable public URL reference (e.g. /images/espresso.jpg)
        image: {
            type: String,
            required: true,
            trim: true,
            maxlength: 500,
        },
        // Real merchant inventory (never deducted by demo orders)
        stock: {
            type: Number,
            required: true,
            default: 0,
            min: [0, "Stock cannot be negative."],
            validate: {
                validator: Number.isInteger,
                message: "Stock must be an integer.",
            },
        },
        // Isolated demo inventory for demo_unpaid checkout testing
        demoStock: {
            type: Number,
            default: 0,
            min: [0, "Demo stock cannot be negative."],
            validate: {
                validator: Number.isInteger,
                message: "Demo stock must be an integer.",
            },
        },
        lowStockThreshold: {
            type: Number,
            default: 5,
            min: [0, "Low stock threshold cannot be negative."],
            validate: {
                validator: Number.isInteger,
                message: "Low stock threshold must be an integer.",
            },
        },
        isAvailable: {
            type: Boolean,
            default: true,
        },
        status: {
            type: String,
            enum: ["active", "archived"],
            default: "active",
        },
        // Unknown / unverified attributes default to empty or "unknown" (never fabricated)
        ingredients: {
            type: [String],
            default: [],
        },
        allergens: {
            type: String,
            default: "unknown",
            trim: true,
            maxlength: 300,
        },
        dietary: {
            type: [String],
            default: [],
        },
        temperature: {
            type: String,
            enum: ["hot", "cold", "unknown"],
            default: "unknown",
        },
        flavorProfile: {
            type: [String],
            default: [],
        },
        caffeineLevel: {
            type: String,
            enum: ["none", "low", "medium", "high", "unknown"],
            default: "unknown",
        },
    },
    {
        timestamps: true,
    }
);

// Unique stable product identifier (sparse allows legacy documents without productCode)
productSchema.index({ productCode: 1 }, { unique: true, sparse: true });

// Compound index for public catalog filtering by status, category, and availability
productSchema.index({ status: 1, category: 1, isAvailable: 1 });

// Text index for product search
productSchema.index({ name: "text", description: "text", category: "text" });

module.exports = mongoose.model("Product", productSchema);
