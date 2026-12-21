const { listProducts } = require("../../services/productService");

const MOOD_HINTS = {
    tired: ["high", "strong", "bold"],
    sleepy: ["high", "strong", "bold"],
    energy: ["high", "strong", "bold"],
    stressed: ["low", "calming", "comforting", "warm"],
    anxious: ["low", "calming", "comforting"],
    calm: ["low", "calming", "earthy"],
    relax: ["low", "comforting", "smooth"],
    sad: ["chocolatey", "sweet", "comforting", "warm"],
    happy: ["refreshing", "sweet", "creamy"],
    hot: ["cold", "iced", "refreshing"],
    cold: ["hot", "warm", "spiced"],
    refresh: ["cold", "refreshing"],
    sweet: ["sweet", "chocolatey"],
};

async function recommendDrink(args) {
    const result = await listProducts({
        maxPrice: args.budget,
        maxPriceExclusive: Boolean(args.budgetExclusive),
        available: true,
        limit: 50,
        includeArchived: false,
        inventoryPool: "demo",
    });

    // Apply hard constraints (temperature, caffeine, dietary when known)
    let candidates = result.items;

    if (args.temperature) {
        candidates = candidates.filter((p) => p.temperature === args.temperature);
    }

    if (args.caffeine) {
        candidates = candidates.filter((p) => p.caffeineLevel === args.caffeine);
    }

    if (args.dietary) {
        const wanted = args.dietary.toLowerCase();
        candidates = candidates.filter(
            (p) => Array.isArray(p.dietary) && p.dietary.some((d) => d.toLowerCase() === wanted)
        );
    }

    // Deterministic preference ranking
    const moodTokens = args.mood ? args.mood.toLowerCase().split(/\s+/) : [];
    const moodKeywords = moodTokens.flatMap((t) => MOOD_HINTS[t] || [t]);
    const flavorWanted = args.flavor ? args.flavor.toLowerCase() : null;

    const scored = candidates.map((p) => {
        let score = 0;
        const reasons = [];

        const flavors = (p.flavorProfile || []).map((f) => f.toLowerCase());
        for (const kw of moodKeywords) {
            if (p.caffeineLevel === kw || p.temperature === kw || flavors.includes(kw)) {
                score += 2;
                reasons.push(`matches "${kw}"`);
            }
        }

        if (flavorWanted && flavors.some((f) => f.includes(flavorWanted))) {
            score += 3;
            reasons.push(`${args.flavor} flavor profile`);
        }

        if (args.budget !== undefined) {
            reasons.push(`within ₹${args.budget} budget`);
        }

        if (args.temperature && p.temperature === args.temperature) {
            reasons.push(`${args.temperature} drink`);
        }

        return {
            product: {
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
                ingredients: p.ingredients.length > 0 ? p.ingredients : "unknown",
                dietary: p.dietary.length > 0 ? p.dietary : "unknown",
                available: true,
                demoStock: p.demoStock,
            },
            score,
            reasons: [...new Set(reasons)].slice(0, 3),
        };
    });

    scored.sort((a, b) => b.score - a.score || a.product.priceInMinorUnits - b.product.priceInMinorUnits);

    const top = scored.slice(0, args.limit || 3);

    return {
        ok: true,
        count: top.length,
        recommendations: top.map((entry) => ({
            ...entry.product,
            reasons: entry.reasons.length > 0 ? entry.reasons : ["available on our current menu"],
        })),
        products: top.map((entry) => entry.product),
        safetyNote: "Allergen and ingredient info marked 'unknown' is unverified. Please ask staff for allergy safety.",
    };
}

module.exports = recommendDrink;
