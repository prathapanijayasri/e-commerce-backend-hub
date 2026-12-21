const mongoose = require("mongoose");

const SUPPORTED_CATEGORIES = Object.freeze([
    "Hot Coffee",
    "Cold Beverages",
    "Tea & Specialty",
]);

const customerPreferenceSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            unique: true,
        },
        personalizationEnabled: {
            type: Boolean,
            default: true,
        },
        // Explicit opt-in consents (default false — never silently enabled)
        orderHistoryConsent: {
            type: Boolean,
            default: false,
        },
        behavioralConsent: {
            type: Boolean,
            default: false,
        },
        preferredCategories: {
            type: [String],
            enum: SUPPORTED_CATEGORIES,
            default: [],
        },
        preferredTemperatures: {
            type: [String],
            enum: ["hot", "cold"],
            default: [],
        },
        preferredFlavors: {
            type: [String],
            default: [],
        },
        caffeinePreference: {
            type: String,
            enum: ["none", "low", "medium", "high", "any"],
            default: "any",
        },
        minBudgetInMinorUnits: {
            type: Number,
            default: null,
            min: 0,
            validate: {
                validator: (v) => v === null || Number.isInteger(v),
                message: "minBudgetInMinorUnits must be an integer or null.",
            },
        },
        maxBudgetInMinorUnits: {
            type: Number,
            default: null,
            min: 0,
            validate: {
                validator: (v) => v === null || Number.isInteger(v),
                message: "maxBudgetInMinorUnits must be an integer or null.",
            },
        },
        dietaryPreferences: {
            type: [String],
            default: [],
        },
        favoriteProductCodes: {
            type: [String],
            default: [],
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("CustomerPreference", customerPreferenceSchema);
module.exports.SUPPORTED_CATEGORIES = SUPPORTED_CATEGORIES;
