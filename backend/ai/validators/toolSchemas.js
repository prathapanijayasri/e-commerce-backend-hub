const { z } = require("zod");

const productCodeField = z
    .string({ required_error: "productCode is required." })
    .trim()
    .toLowerCase()
    .min(1, "productCode cannot be empty.")
    .max(64, "productCode is too long.");

const quantityField = z
    .number({ required_error: "quantity is required." })
    .int("Quantity must be a whole number.")
    .min(1, "Quantity must be at least 1.")
    .max(20, "Maximum quantity is 20 per product.");

const TOOL_SCHEMAS = {
    searchMenu: z.object({
        query: z.string().trim().max(100).optional(),
        category: z.string().trim().max(60).optional(),
        minPrice: z.number().finite().nonnegative().max(100000).optional(),
        maxPrice: z.number().finite().nonnegative().max(100000).optional(),
        maxPriceExclusive: z.boolean().optional().default(false),
        temperature: z.enum(["hot", "cold"]).optional(),
        availableOnly: z.boolean().optional().default(true),
        limit: z.number().int().min(1).max(20).optional().default(12),
    }),

    getProductDetails: z.object({
        productCode: productCodeField,
    }),

    checkStock: z.object({
        productCode: productCodeField,
        quantity: quantityField.optional().default(1),
    }),

    recommendDrink: z.object({
        mood: z.string().trim().max(100).optional(),
        category: z.string().trim().max(60).optional(),
        budget: z.number().finite().nonnegative().max(100000).optional(),
        budgetExclusive: z.boolean().optional().default(false),
        temperature: z.enum(["hot", "cold"]).optional(),
        flavor: z.string().trim().max(60).optional(),
        dietary: z.string().trim().max(60).optional(),
        caffeine: z.enum(["none", "low", "medium", "high"]).optional(),
        useHistory: z.boolean().optional().default(true),
        excludeUsual: z.boolean().optional().default(false),
        limit: z.number().int().min(1).max(5).optional().default(3),
    }),

    getCart: z.object({}),

    addToCart: z.object({
        productCode: productCodeField,
        quantity: quantityField.optional().default(1),
    }),

    updateCart: z.object({
        productCode: productCodeField,
        quantity: quantityField,
    }),

    removeFromCart: z.object({
        productCode: productCodeField,
    }),

    getOrderHistory: z.object({
        page: z.number().int().min(1).max(100).optional().default(1),
        limit: z.number().int().min(1).max(20).optional().default(5),
    }),

    getOrderStatus: z.object({
        orderIdentifier: z.string().trim().min(1).max(64),
    }),

    prepareCheckout: z.object({}),
};

module.exports = {
    TOOL_SCHEMAS,
};
