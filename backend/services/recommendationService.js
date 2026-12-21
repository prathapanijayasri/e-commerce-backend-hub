const { listProducts } = require("./productService");
const { getPreferencesForUser } = require("./preferenceService");
const { getCustomerOrderInsights } = require("./customerInsightsService");

const DEFAULT_WEIGHTS = Object.freeze({
    explicitPreference: 0.40,
    orderHistoryAffinity: 0.25,
    favoriteBoost: 0.15,
    budgetAffinity: 0.10,
    timeOfDay: 0.05,
    diversity: 0.05,
});

function getTimeOfDayTemperature(hour = new Date().getHours()) {
    // Simple deterministic heuristic: warm drinks morning/evening, cold drinks afternoon
    if (hour >= 12 && hour < 17) return "cold";
    return "hot";
}

function getMoodKeywords(mood) {
    const hints = {
        tired: ["high", "strong", "bold"],
        sleepy: ["high", "strong", "bold"],
        energy: ["high", "strong", "bold"],
        stressed: ["low", "calming", "comforting", "warm"],
        anxious: ["low", "calming", "comforting"],
        calm: ["low", "calming", "earthy"],
        relax: ["low", "comforting", "smooth"],
        sad: ["chocolatey", "sweet", "comforting", "warm"],
        happy: ["refreshing", "sweet", "creamy"],
        refresh: ["cold", "refreshing"],
        sweet: ["sweet", "chocolatey"],
    };
    if (!mood) return [];
    return String(mood)
        .toLowerCase()
        .split(/\s+/)
        .flatMap((token) => hints[token] || [token]);
}

/**
 * Deterministic, content-based recommendation engine.
 *
 * 1. Filters strictly on canonical active coffee products, demo availability,
 *    and current explicit request constraints (which ALWAYS override saved prefs).
 * 2. Computes normalized weighted score across available enabled signals.
 * 3. Breaks ties deterministically by (score desc, price asc, productCode asc).
 * 4. Returns verified human-readable reasons (never fabricated confidence scores).
 */
async function getRecommendations({
    userId = null,
    mood,
    category,
    budget,
    budgetExclusive = false,
    temperature,
    flavor,
    dietary,
    caffeine,
    useHistory = true,
    excludeUsual = false,
    limit = 4,
    weights = DEFAULT_WEIGHTS,
    hour = new Date().getHours(),
} = {}) {
    const boundedLimit = Math.min(Math.max(Number(limit) || 4, 1), 12);

    // 1. Load preferences & optional order insights (strictly opt-in & user-scoped)
    const prefs = userId ? await getPreferencesForUser(userId) : null;
    const isPersonalized = Boolean(userId && prefs && prefs.personalizationEnabled);
    const shouldUseHistory = Boolean(
        isPersonalized && prefs.orderHistoryConsent && useHistory !== false
    );

    const insights = shouldUseHistory
        ? await getCustomerOrderInsights(userId)
        : null;

    // 2. Fetch active, available canonical coffee products (excludes archived & legacy iPhone 15)
    const catalogResult = await listProducts({
        category: category && category !== "all" ? category : undefined,
        maxPrice: budget,
        maxPriceExclusive: Boolean(budgetExclusive),
        available: true,
        limit: 50,
        includeArchived: false,
        inventoryPool: "demo",
    });

    // 3. Apply explicit request hard constraints (always override saved preferences)
    let candidates = catalogResult.items;

    if (temperature) {
        candidates = candidates.filter((p) => p.temperature === temperature);
    }

    if (caffeine && caffeine !== "any") {
        candidates = candidates.filter((p) => p.caffeineLevel === caffeine);
    }

    if (dietary) {
        const wanted = String(dietary).trim().toLowerCase();
        candidates = candidates.filter(
            (p) => Array.isArray(p.dietary) && p.dietary.some((d) => d.toLowerCase() === wanted)
        );
    }

    const usualCodes = new Set(
        (insights?.frequentProducts || []).map((fp) => fp.productCode)
    );
    if (excludeUsual && usualCodes.size > 0) {
        candidates = candidates.filter((p) => !usualCodes.has(p.productCode));
    }

    if (candidates.length === 0) {
        return {
            isPersonalized,
            heading: isPersonalized ? "Recommended for You" : "Explore Our Menu",
            usedOrderHistory: shouldUseHistory && (insights?.analyzedOrderCount || 0) > 0,
            items: [],
            reorderCandidates: shouldUseHistory ? insights?.reorderCandidates || [] : [],
            safetyNote: "Allergen and ingredient details marked 'unknown' are unverified. Please ask café staff.",
        };
    }

    // 4. Determine which weight signals are active & normalize
    const hasPrefSignal = Boolean(
        isPersonalized &&
            (prefs.preferredCategories.length > 0 ||
                prefs.preferredTemperatures.length > 0 ||
                prefs.preferredFlavors.length > 0 ||
                (prefs.caffeinePreference && prefs.caffeinePreference !== "any"))
    );
    const hasHistorySignal = Boolean(shouldUseHistory && insights && insights.frequentProducts.length > 0);
    const hasFavoriteSignal = Boolean(isPersonalized && prefs.favoriteProductCodes.length > 0);
    const hasBudgetSignal = Boolean(
        (budget !== undefined) ||
            (isPersonalized && (prefs.minBudgetInMinorUnits !== null || prefs.maxBudgetInMinorUnits !== null))
    );

    const activeWeightSum =
        (hasPrefSignal || mood || flavor ? weights.explicitPreference : 0) +
        (hasHistorySignal ? weights.orderHistoryAffinity : 0) +
        (hasFavoriteSignal ? weights.favoriteBoost : 0) +
        (hasBudgetSignal ? weights.budgetAffinity : 0) +
        weights.timeOfDay +
        weights.diversity;

    const norm = (w) => (activeWeightSum > 0 ? w / activeWeightSum : 0);

    const moodKeywords = getMoodKeywords(mood);
    const flavorWanted = flavor ? String(flavor).toLowerCase() : null;
    const preferredTempByTime = getTimeOfDayTemperature(hour);
    const favoriteSet = new Set(isPersonalized ? prefs.favoriteProductCodes : []);
    const historyMaxQty = Math.max(
        1,
        ...(insights?.frequentProducts || []).map((fp) => fp.totalQuantity)
    );
    const historyQtyMap = new Map(
        (insights?.frequentProducts || []).map((fp) => [fp.productCode, fp.totalQuantity])
    );

    // 5. Score every eligible product deterministically
    const scored = candidates.map((p) => {
        const reasons = [];
        let totalScore = 0;

        // A. Explicit preference & current mood/flavor match
        let prefScore = 0;
        const flavors = (p.flavorProfile || []).map((f) => f.toLowerCase());

        if (moodKeywords.length > 0) {
            for (const kw of moodKeywords) {
                if (p.caffeineLevel === kw || p.temperature === kw || flavors.includes(kw)) {
                    prefScore = Math.min(1, prefScore + 0.45);
                    reasons.push(`matches "${kw}"`);
                }
            }
        }
        if (flavorWanted && flavors.some((f) => f.includes(flavorWanted))) {
            prefScore = Math.min(1, prefScore + 0.5);
            reasons.push(`${flavor} flavor`);
        }
        if (hasPrefSignal) {
            if (prefs.preferredCategories.includes(p.category)) {
                prefScore = Math.min(1, prefScore + 0.35);
                reasons.push(`matches your ${p.category} preference`);
            }
            if (prefs.preferredTemperatures.includes(p.temperature)) {
                prefScore = Math.min(1, prefScore + 0.3);
                reasons.push(`matches your ${p.temperature} drink preference`);
            }
            if (prefs.caffeinePreference !== "any" && p.caffeineLevel === prefs.caffeinePreference) {
                prefScore = Math.min(1, prefScore + 0.25);
                reasons.push(`${p.caffeineLevel} caffeine preference`);
            }
            for (const pf of prefs.preferredFlavors) {
                if (flavors.includes(pf)) {
                    prefScore = Math.min(1, prefScore + 0.25);
                    reasons.push(`${pf} flavor preference`);
                    break;
                }
            }
        }
        totalScore += prefScore * norm(hasPrefSignal || mood || flavor ? weights.explicitPreference : 0);

        // B. Order history affinity (only when explicitly consented)
        if (hasHistorySignal) {
            const qty = historyQtyMap.get(p.productCode) || 0;
            if (qty > 0) {
                totalScore += (qty / historyMaxQty) * norm(weights.orderHistoryAffinity);
                reasons.push("from your previous orders");
            }
        }

        // C. Favorite products boost
        if (hasFavoriteSignal && favoriteSet.has(p.productCode)) {
            totalScore += 1 * norm(weights.favoriteBoost);
            reasons.push("in your favorites");
        }

        // D. Budget preference match
        if (hasBudgetSignal) {
            let inBudget = false;
            if (budget !== undefined) {
                inBudget = true;
                reasons.push(budgetExclusive ? `under ₹${budget}` : `within ₹${budget}`);
            } else if (isPersonalized) {
                const minOk = prefs.minBudgetInMinorUnits === null || p.priceInMinorUnits >= prefs.minBudgetInMinorUnits;
                const maxOk = prefs.maxBudgetInMinorUnits === null || p.priceInMinorUnits <= prefs.maxBudgetInMinorUnits;
                inBudget = minOk && maxOk;
                if (inBudget) reasons.push("within your saved budget");
            }
            if (inBudget) totalScore += 1 * norm(weights.budgetAffinity);
        }

        // E. Time-of-day context (gentle tie-breaker)
        if (p.temperature === preferredTempByTime) {
            totalScore += 1 * norm(weights.timeOfDay);
        }

        return {
            product: p,
            score: totalScore,
            reasons: [...new Set(reasons)].slice(0, 3),
        };
    });

    // Deterministic sort: highest score -> lowest price -> alphabetical productCode
    scored.sort((a, b) => {
        if (Math.abs(b.score - a.score) > 1e-9) return b.score - a.score;
        if (a.product.priceInMinorUnits !== b.product.priceInMinorUnits) {
            return a.product.priceInMinorUnits - b.product.priceInMinorUnits;
        }
        return a.product.productCode.localeCompare(b.product.productCode);
    });

    // Gentle category diversity cap only when customer did NOT explicitly request one category
    const selected = [];
    const seenCategories = new Map();
    const deferred = [];
    const enforceDiversityCap = !category || category === "all";

    for (const entry of scored) {
        if (selected.length >= boundedLimit) break;
        const catCount = seenCategories.get(entry.product.category) || 0;
        if (!enforceDiversityCap || catCount < 2 || scored.length <= boundedLimit) {
            selected.push(entry);
            seenCategories.set(entry.product.category, catCount + 1);
        } else {
            deferred.push(entry);
        }
    }
    for (const entry of deferred) {
        if (selected.length >= boundedLimit) break;
        selected.push(entry);
    }

    const items = selected.map(({ product, reasons }) => ({
        ...product,
        available: product.isAvailable && product.demoStock > 0,
        isFavorite: favoriteSet.has(product.productCode),
        reasons: reasons.length > 0 ? reasons : ["available on our current menu"],
    }));

    return {
        isPersonalized,
        heading: isPersonalized ? "Recommended for You" : "Explore Our Menu",
        usedOrderHistory: Boolean(shouldUseHistory && insights && insights.analyzedOrderCount > 0),
        items,
        reorderCandidates: shouldUseHistory ? insights?.reorderCandidates || [] : [],
        safetyNote: "Allergen and ingredient details marked 'unknown' are unverified. Please ask café staff.",
    };
}

module.exports = {
    DEFAULT_WEIGHTS,
    getTimeOfDayTemperature,
    getRecommendations,
};
