const { listProducts } = require("../../services/productService");

function formatPublicProduct(p) {
    return {
        id: p.productCode,
        productCode: p.productCode,
        name: p.name,
        description: p.description,
        category: p.category,
        price: p.price,
        priceInMinorUnits: p.priceInMinorUnits,
        currency: p.currency || "INR",
        image: p.image,
        temperature: p.temperature || "unknown",
        caffeineLevel: p.caffeineLevel || "unknown",
        flavorProfile: p.flavorProfile || [],
        allergens: p.allergens || "unknown",
        available: p.isAvailable && p.demoStock > 0,
        demoStock: p.demoStock,
    };
}

async function searchMenu(args) {
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) {
        return { ok: false, error: "Minimum budget cannot be greater than maximum budget." };
    }

    const result = await listProducts({
        search: args.query,
        category: args.category,
        minPrice: args.minPrice,
        maxPrice: args.maxPrice,
        maxPriceExclusive: Boolean(args.maxPriceExclusive),
        available: args.availableOnly ? true : undefined,
        limit: Math.min(args.limit || 12, 20),
        sort: "price_asc",
        includeArchived: false,
        inventoryPool: "demo",
    });

    let items = result.items;
    if (args.temperature) {
        items = items.filter((p) => p.temperature === args.temperature);
    }

    const formatted = items.map(formatPublicProduct);
    return {
        ok: true,
        count: formatted.length,
        products: formatted,
        inventoryNote: "Availability reflects isolated demo stock and does not reserve items.",
    };
}

module.exports = searchMenu;
