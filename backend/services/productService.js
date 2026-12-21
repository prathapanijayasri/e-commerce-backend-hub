const mongoose = require("mongoose");
const Product = require("../models/Product");

const LEGACY_ID_ALIASES = Object.freeze({
    drip: "drip-coffee",
    matcha: "iced-matcha",
    chai: "chai-latte",
});

function resolveProductCode(rawId) {
    if (typeof rawId !== "string") return null;
    const normalized = rawId.trim().toLowerCase();
    if (!normalized) return null;
    if (Object.prototype.hasOwnProperty.call(LEGACY_ID_ALIASES, normalized)) {
        return LEGACY_ID_ALIASES[normalized];
    }
    return normalized;
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getEffectiveOrderableStock(product, inventoryPool = "demo") {
    return inventoryPool === "merchant" ? product.stock : product.demoStock;
}

function serializeProduct(doc) {
    if (!doc) return null;
    const priceInMinorUnits = doc.priceInMinorUnits ?? 0;
    const stock = doc.stock ?? 0;
    const demoStock = doc.demoStock ?? 0;
    const lowStockThreshold = doc.lowStockThreshold ?? 5;
    const isArchived = doc.status === "archived";
    const isAvailable = Boolean(doc.isAvailable) && !isArchived;

    return {
        _id: doc._id ? doc._id.toString() : undefined,
        id: doc.productCode || (doc._id ? doc._id.toString() : undefined),
        productCode: doc.productCode || null,
        name: doc.name,
        description: doc.description,
        category: doc.category,
        priceInMinorUnits,
        price: priceInMinorUnits / 100,
        currency: doc.currency || "INR",
        image: doc.image,
        stock,
        demoStock,
        lowStockThreshold,
        isLowStock: stock > 0 && stock <= lowStockThreshold,
        isAvailable,
        inStock: isAvailable && stock > 0,
        demoInStock: isAvailable && demoStock > 0,
        status: doc.status || "active",
        ingredients: Array.isArray(doc.ingredients) ? doc.ingredients : [],
        allergens: doc.allergens || "unknown",
        dietary: Array.isArray(doc.dietary) ? doc.dietary : [],
        temperature: doc.temperature || "unknown",
        flavorProfile: Array.isArray(doc.flavorProfile) ? doc.flavorProfile : [],
        caffeineLevel: doc.caffeineLevel || "unknown",
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
}

function buildSortOption(sort) {
    switch (sort) {
        case "price_asc":
            return { priceInMinorUnits: 1, name: 1 };
        case "price_desc":
            return { priceInMinorUnits: -1, name: 1 };
        case "name_asc":
            return { name: 1 };
        case "name_desc":
            return { name: -1 };
        case "newest":
        default:
            return { createdAt: -1, name: 1 };
    }
}

async function listProducts({
    search,
    category,
    minPrice,
    maxPrice,
    maxPriceExclusive = false,
    available,
    sort = "name_asc",
    page = 1,
    limit = 20,
    includeArchived = false,
    inventoryPool = "demo",
} = {}) {
    const filter = {};
    const poolField = inventoryPool === "merchant" ? "stock" : "demoStock";

    if (!includeArchived) {
        filter.status = "active";
        // Exclude legacy non-catalog records lacking a canonical productCode (e.g. iPhone 15)
        filter.productCode = { $exists: true, $type: "string", $ne: "" };
    }

    if (category && category !== "all") {
        filter.category = { $regex: new RegExp(`^${escapeRegex(category)}$`, "i") };
    }

    if (search) {
        const safeRegex = new RegExp(escapeRegex(search), "i");
        filter.$or = [
            { name: safeRegex },
            { description: safeRegex },
            { category: safeRegex },
        ];
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
        filter.priceInMinorUnits = {};
        if (minPrice !== undefined) {
            filter.priceInMinorUnits.$gte = Math.round(minPrice * 100);
        }
        if (maxPrice !== undefined) {
            if (maxPriceExclusive) {
                filter.priceInMinorUnits.$lt = Math.round(maxPrice * 100);
            } else {
                filter.priceInMinorUnits.$lte = Math.round(maxPrice * 100);
            }
        }
    }

    if (available === true) {
        filter.isAvailable = true;
        filter.status = "active";
        filter[poolField] = { $gt: 0 };
    } else if (available === false) {
        filter[poolField] = 0;
    }

    const boundedLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
    const boundedPage = Math.max(Number(page) || 1, 1);
    const skip = (boundedPage - 1) * boundedLimit;

    const [docs, total] = await Promise.all([
        Product.find(filter)
            .sort(buildSortOption(sort))
            .skip(skip)
            .limit(boundedLimit)
            .lean(),
        Product.countDocuments(filter),
    ]);

    return {
        items: docs.map(serializeProduct),
        pagination: {
            page: boundedPage,
            limit: boundedLimit,
            total,
            totalPages: Math.max(Math.ceil(total / boundedLimit), 1),
        },
    };
}

async function getProductDocumentByIdentifier(identifier, { includeArchived = false } = {}) {
    const resolvedCode = resolveProductCode(identifier);
    const baseFilter = includeArchived
        ? {}
        : { status: "active", productCode: { $exists: true, $type: "string", $ne: "" } };

    if (resolvedCode) {
        const byCode = await Product.findOne({ ...baseFilter, productCode: resolvedCode }).lean();
        if (byCode) return byCode;
    }

    if (mongoose.Types.ObjectId.isValid(identifier)) {
        return Product.findOne({ ...baseFilter, _id: identifier }).lean();
    }

    return null;
}

async function getProductByIdentifier(identifier, options = {}) {
    const doc = await getProductDocumentByIdentifier(identifier, options);
    return serializeProduct(doc);
}

async function getProductsByCodes(codes, { includeArchived = false } = {}) {
    const resolvedCodes = [...new Set(codes.map(resolveProductCode).filter(Boolean))];
    if (resolvedCodes.length === 0) return new Map();

    const filter = { productCode: { $in: resolvedCodes } };
    if (!includeArchived) {
        filter.status = "active";
    }

    const docs = await Product.find(filter).lean();
    return new Map(docs.map((doc) => [doc.productCode, doc]));
}

/**
 * Returns compact, verified menu context from MongoDB for the AI Barista.
 * Excludes archived and unavailable products and bounds context size.
 */
async function getActiveMenuForAssistant(maxItems = 20, inventoryPool = "demo") {
    const poolField = inventoryPool === "merchant" ? "stock" : "demoStock";
    const docs = await Product.find({
        status: "active",
        isAvailable: true,
        productCode: { $exists: true, $type: "string", $ne: "" },
        [poolField]: { $gt: 0 },
    })
        .select("productCode name priceInMinorUnits temperature caffeineLevel flavorProfile ingredients allergens dietary")
        .sort({ name: 1 })
        .limit(maxItems)
        .lean();

    return docs.map((doc) => ({
        id: doc.productCode || doc._id.toString(),
        name: String(doc.name).slice(0, 80),
        priceINR: (doc.priceInMinorUnits || 0) / 100,
        temperature: doc.temperature || "unknown",
        caffeine: doc.caffeineLevel || "unknown",
        flavor: Array.isArray(doc.flavorProfile) ? doc.flavorProfile.slice(0, 5) : [],
        ingredients: Array.isArray(doc.ingredients) && doc.ingredients.length > 0 ? doc.ingredients.slice(0, 8) : "unknown",
        allergens: doc.allergens || "unknown",
        dietary: Array.isArray(doc.dietary) && doc.dietary.length > 0 ? doc.dietary.slice(0, 5) : "unknown",
    }));
}

module.exports = {
    LEGACY_ID_ALIASES,
    resolveProductCode,
    getEffectiveOrderableStock,
    serializeProduct,
    listProducts,
    getProductDocumentByIdentifier,
    getProductByIdentifier,
    getProductsByCodes,
    getActiveMenuForAssistant,
};
