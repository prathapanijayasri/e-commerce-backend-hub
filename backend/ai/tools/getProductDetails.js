const { getProductByIdentifier } = require("../../services/productService");

async function getProductDetails(args) {
    const product = await getProductByIdentifier(args.productCode, { includeArchived: false });
    if (!product) {
        return {
            ok: false,
            error: `No active menu product found matching "${args.productCode}".`,
        };
    }

    const formatted = {
        id: product.productCode,
        productCode: product.productCode,
        name: product.name,
        description: product.description,
        category: product.category,
        price: product.price,
        priceInMinorUnits: product.priceInMinorUnits,
        currency: product.currency || "INR",
        image: product.image,
        ingredients: product.ingredients.length > 0 ? product.ingredients : "unknown",
        allergens: product.allergens || "unknown",
        dietary: product.dietary.length > 0 ? product.dietary : "unknown",
        temperature: product.temperature || "unknown",
        caffeineLevel: product.caffeineLevel || "unknown",
        flavorProfile: product.flavorProfile || [],
        available: product.isAvailable && product.demoStock > 0,
        demoStock: product.demoStock,
    };

    return {
        ok: true,
        product: formatted,
        products: [formatted],
        note: "Attributes marked 'unknown' are unverified. Ask café staff before making allergen assumptions.",
    };
}

module.exports = getProductDetails;
