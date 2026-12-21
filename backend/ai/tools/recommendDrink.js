const { getRecommendations } = require("../../services/recommendationService");

/**
 * Upgraded Phase 4 recommendDrink tool backed by deterministic recommendationService.
 * Uses only minimal derived context; never mutates carts or preferences.
 */
async function recommendDrink(args, context) {
    const result = await getRecommendations({
        userId: context?.user?.id || null,
        mood: args.mood,
        category: args.category,
        budget: args.budget,
        budgetExclusive: Boolean(args.budgetExclusive),
        temperature: args.temperature,
        flavor: args.flavor,
        dietary: args.dietary,
        caffeine: args.caffeine,
        useHistory: args.useHistory !== false,
        excludeUsual: Boolean(args.excludeUsual),
        limit: args.limit || 3,
    });

    const formatted = result.items.map((p) => ({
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
        ingredients: Array.isArray(p.ingredients) && p.ingredients.length > 0 ? p.ingredients : "unknown",
        dietary: Array.isArray(p.dietary) && p.dietary.length > 0 ? p.dietary : "unknown",
        available: true,
        demoStock: p.demoStock,
        reasons: p.reasons,
    }));

    return {
        ok: true,
        isPersonalized: result.isPersonalized,
        usedOrderHistory: result.usedOrderHistory,
        count: formatted.length,
        recommendations: formatted,
        products: formatted,
        safetyNote: result.safetyNote,
    };
}

module.exports = recommendDrink;
