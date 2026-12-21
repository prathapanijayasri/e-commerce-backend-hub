const { TOOL_SCHEMAS } = require("./validators/toolSchemas");

const searchMenu = require("./tools/searchMenu");
const getProductDetails = require("./tools/getProductDetails");
const checkStock = require("./tools/checkStock");
const recommendDrink = require("./tools/recommendDrink");
const getCart = require("./tools/getCart");
const addToCart = require("./tools/addToCart");
const updateCart = require("./tools/updateCart");
const removeFromCart = require("./tools/removeFromCart");
const getOrderHistory = require("./tools/getOrderHistory");
const getOrderStatus = require("./tools/getOrderStatus");
const prepareCheckout = require("./tools/prepareCheckout");

/**
 * Explicit allowlist of all AI Barista tools.
 * No admin, inventory-mutation, database-query, shell, or arbitrary HTTP tools exist here.
 */
const TOOL_REGISTRY = Object.freeze({
    searchMenu: {
        name: "searchMenu",
        requiresAuth: false,
        isMutation: false,
        statusLabel: "Searching menu",
        schema: TOOL_SCHEMAS.searchMenu,
        handler: searchMenu,
        declaration: {
            name: "searchMenu",
            description: "Search active coffee menu items from MongoDB by keyword, category, budget (INR), temperature, or availability.",
            parameters: {
                type: "OBJECT",
                properties: {
                    query: { type: "STRING", description: "Optional search term such as espresso or matcha." },
                    category: { type: "STRING", description: "Category such as Hot Coffee, Cold Beverages, or Tea & Specialty." },
                    minPrice: { type: "NUMBER", description: "Minimum price in INR." },
                    maxPrice: { type: "NUMBER", description: "Maximum price/budget in INR." },
                    temperature: { type: "STRING", enum: ["hot", "cold"], description: "Filter by hot or cold drink." },
                    availableOnly: { type: "BOOLEAN", description: "Set true to return only available drinks." },
                    limit: { type: "INTEGER", description: "Maximum results to return (1-20)." },
                },
            },
        },
    },

    getProductDetails: {
        name: "getProductDetails",
        requiresAuth: false,
        isMutation: false,
        statusLabel: "Checking drink details",
        schema: TOOL_SCHEMAS.getProductDetails,
        handler: getProductDetails,
        declaration: {
            name: "getProductDetails",
            description: "Retrieve verified details for a specific coffee product (price, ingredients, allergens, dietary, caffeine, availability).",
            parameters: {
                type: "OBJECT",
                properties: {
                    productCode: { type: "STRING", description: "Canonical product code (e.g. espresso, iced-matcha) or legacy alias (drip, matcha, chai)." },
                },
                required: ["productCode"],
            },
        },
    },

    checkStock: {
        name: "checkStock",
        requiresAuth: false,
        isMutation: false,
        statusLabel: "Checking availability",
        schema: TOOL_SCHEMAS.checkStock,
        handler: checkStock,
        declaration: {
            name: "checkStock",
            description: "Check whether a requested product and quantity are currently available in demo stock without modifying inventory.",
            parameters: {
                type: "OBJECT",
                properties: {
                    productCode: { type: "STRING", description: "Canonical product code or legacy alias." },
                    quantity: { type: "INTEGER", description: "Requested quantity (1-20)." },
                },
                required: ["productCode"],
            },
        },
    },

    recommendDrink: {
        name: "recommendDrink",
        requiresAuth: false,
        isMutation: false,
        statusLabel: "Finding recommendations",
        schema: TOOL_SCHEMAS.recommendDrink,
        handler: recommendDrink,
        declaration: {
            name: "recommendDrink",
            description: "Recommend available drinks from MongoDB based on mood, budget (INR), temperature, flavor, dietary preference, or caffeine level.",
            parameters: {
                type: "OBJECT",
                properties: {
                    mood: { type: "STRING", description: "Customer mood, e.g. tired, stressed, happy, calm." },
                    category: { type: "STRING", description: "Optional category: Hot Coffee, Cold Beverages, or Tea & Specialty." },
                    budget: { type: "NUMBER", description: "Maximum price in INR." },
                    budgetExclusive: { type: "BOOLEAN", description: "Set true for strict 'under X' queries so price == X is excluded." },
                    temperature: { type: "STRING", enum: ["hot", "cold"], description: "Hot or cold preference." },
                    flavor: { type: "STRING", description: "Flavor preference such as bold, sweet, chocolatey, earthy." },
                    dietary: { type: "STRING", description: "Dietary preference if known." },
                    caffeine: { type: "STRING", enum: ["none", "low", "medium", "high"], description: "Desired caffeine level." },
                    useHistory: { type: "BOOLEAN", description: "Set false when customer asks NOT to use previous orders." },
                    excludeUsual: { type: "BOOLEAN", description: "Set true when customer asks for something different from usual orders." },
                    limit: { type: "INTEGER", description: "Maximum recommendations (1-5)." },
                },
            },
        },
    },

    getCart: {
        name: "getCart",
        requiresAuth: true,
        isMutation: false,
        statusLabel: "Loading your cart",
        schema: TOOL_SCHEMAS.getCart,
        handler: getCart,
        declaration: {
            name: "getCart",
            description: "Retrieve the authenticated customer's current shopping cart with live prices and availability.",
            parameters: {
                type: "OBJECT",
                properties: {},
            },
        },
    },

    addToCart: {
        name: "addToCart",
        requiresAuth: true,
        isMutation: true,
        statusLabel: "Updating cart",
        schema: TOOL_SCHEMAS.addToCart,
        handler: addToCart,
        declaration: {
            name: "addToCart",
            description: "Add a product and quantity (1-20) to the authenticated customer's cart. ONLY call when the customer explicitly asks to add the item.",
            parameters: {
                type: "OBJECT",
                properties: {
                    productCode: { type: "STRING", description: "Canonical product code (e.g. espresso, latte, cappuccino)." },
                    quantity: { type: "INTEGER", description: "Quantity to add (1-20)." },
                },
                required: ["productCode"],
            },
        },
    },

    updateCart: {
        name: "updateCart",
        requiresAuth: true,
        isMutation: true,
        statusLabel: "Updating cart",
        schema: TOOL_SCHEMAS.updateCart,
        handler: updateCart,
        declaration: {
            name: "updateCart",
            description: "Set the exact quantity (1-20) of an existing item in the authenticated customer's cart. ONLY call when explicitly requested.",
            parameters: {
                type: "OBJECT",
                properties: {
                    productCode: { type: "STRING", description: "Canonical product code." },
                    quantity: { type: "INTEGER", description: "New exact quantity (1-20)." },
                },
                required: ["productCode", "quantity"],
            },
        },
    },

    removeFromCart: {
        name: "removeFromCart",
        requiresAuth: true,
        isMutation: true,
        statusLabel: "Updating cart",
        schema: TOOL_SCHEMAS.removeFromCart,
        handler: removeFromCart,
        declaration: {
            name: "removeFromCart",
            description: "Remove a specific product from the authenticated customer's cart. ONLY call when explicitly requested.",
            parameters: {
                type: "OBJECT",
                properties: {
                    productCode: { type: "STRING", description: "Canonical product code to remove." },
                },
                required: ["productCode"],
            },
        },
    },

    getOrderHistory: {
        name: "getOrderHistory",
        requiresAuth: true,
        isMutation: false,
        statusLabel: "Checking order history",
        schema: TOOL_SCHEMAS.getOrderHistory,
        handler: getOrderHistory,
        declaration: {
            name: "getOrderHistory",
            description: "Retrieve the authenticated customer's own past orders with pagination.",
            parameters: {
                type: "OBJECT",
                properties: {
                    page: { type: "INTEGER", description: "Page number (starts at 1)." },
                    limit: { type: "INTEGER", description: "Orders per page (1-20)." },
                },
            },
        },
    },

    getOrderStatus: {
        name: "getOrderStatus",
        requiresAuth: true,
        isMutation: false,
        statusLabel: "Checking order status",
        schema: TOOL_SCHEMAS.getOrderStatus,
        handler: getOrderStatus,
        declaration: {
            name: "getOrderStatus",
            description: "Retrieve the recorded status of a specific order belonging to the authenticated customer.",
            parameters: {
                type: "OBJECT",
                properties: {
                    orderIdentifier: { type: "STRING", description: "Order number (e.g. SS-20261221-XXXXXX) or MongoDB order ID." },
                },
                required: ["orderIdentifier"],
            },
        },
    },

    prepareCheckout: {
        name: "prepareCheckout",
        requiresAuth: true,
        isMutation: false,
        statusLabel: "Preparing checkout summary",
        schema: TOOL_SCHEMAS.prepareCheckout,
        handler: prepareCheckout,
        declaration: {
            name: "prepareCheckout",
            description: "Revalidate the authenticated customer's cart and prepare a demo checkout summary. NEVER places an order or deducts stock.",
            parameters: {
                type: "OBJECT",
                properties: {},
            },
        },
    },
});

function getToolDefinition(toolName) {
    if (typeof toolName !== "string") return null;
    return Object.prototype.hasOwnProperty.call(TOOL_REGISTRY, toolName)
        ? TOOL_REGISTRY[toolName]
        : null;
}

function getFunctionDeclarationsForUser({ isAuthenticated }) {
    return Object.values(TOOL_REGISTRY)
        .filter((tool) => isAuthenticated || !tool.requiresAuth)
        .map((tool) => tool.declaration);
}

module.exports = {
    TOOL_REGISTRY,
    getToolDefinition,
    getFunctionDeclarationsForUser,
};
