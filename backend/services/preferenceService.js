const CustomerPreference = require("../models/CustomerPreference");
const { resolveProductCode } = require("./productService");

function getDefaultPreferences() {
    return {
        hasSavedPreferences: false,
        personalizationEnabled: true,
        orderHistoryConsent: false,
        behavioralConsent: false,
        preferredCategories: [],
        preferredTemperatures: [],
        preferredFlavors: [],
        caffeinePreference: "any",
        minBudgetInMinorUnits: null,
        maxBudgetInMinorUnits: null,
        minBudget: null,
        maxBudget: null,
        dietaryPreferences: [],
        favoriteProductCodes: [],
    };
}

function serializePreferences(doc) {
    if (!doc) return getDefaultPreferences();

    return {
        hasSavedPreferences: true,
        personalizationEnabled: Boolean(doc.personalizationEnabled),
        orderHistoryConsent: Boolean(doc.orderHistoryConsent),
        behavioralConsent: Boolean(doc.behavioralConsent),
        preferredCategories: Array.isArray(doc.preferredCategories) ? doc.preferredCategories : [],
        preferredTemperatures: Array.isArray(doc.preferredTemperatures) ? doc.preferredTemperatures : [],
        preferredFlavors: Array.isArray(doc.preferredFlavors) ? doc.preferredFlavors : [],
        caffeinePreference: doc.caffeinePreference || "any",
        minBudgetInMinorUnits: doc.minBudgetInMinorUnits ?? null,
        maxBudgetInMinorUnits: doc.maxBudgetInMinorUnits ?? null,
        minBudget: doc.minBudgetInMinorUnits !== null && doc.minBudgetInMinorUnits !== undefined
            ? doc.minBudgetInMinorUnits / 100
            : null,
        maxBudget: doc.maxBudgetInMinorUnits !== null && doc.maxBudgetInMinorUnits !== undefined
            ? doc.maxBudgetInMinorUnits / 100
            : null,
        dietaryPreferences: Array.isArray(doc.dietaryPreferences) ? doc.dietaryPreferences : [],
        favoriteProductCodes: Array.isArray(doc.favoriteProductCodes) ? doc.favoriteProductCodes : [],
        updatedAt: doc.updatedAt,
    };
}

async function getPreferencesForUser(userId) {
    if (!userId) return getDefaultPreferences();
    const doc = await CustomerPreference.findOne({ userId }).lean();
    return serializePreferences(doc);
}

async function upsertPreferencesForUser(userId, payload) {
    const updates = {};

    const booleanFields = [
        "personalizationEnabled",
        "orderHistoryConsent",
        "behavioralConsent",
    ];
    for (const field of booleanFields) {
        if (payload[field] !== undefined) {
            updates[field] = Boolean(payload[field]);
        }
    }

    if (payload.preferredCategories !== undefined) {
        updates.preferredCategories = [...new Set(payload.preferredCategories)];
    }
    if (payload.preferredTemperatures !== undefined) {
        updates.preferredTemperatures = [...new Set(payload.preferredTemperatures)];
    }
    if (payload.preferredFlavors !== undefined) {
        updates.preferredFlavors = [
            ...new Set(payload.preferredFlavors.map((f) => f.trim().toLowerCase()).filter(Boolean)),
        ].slice(0, 10);
    }
    if (payload.caffeinePreference !== undefined) {
        updates.caffeinePreference = payload.caffeinePreference;
    }
    if (payload.dietaryPreferences !== undefined) {
        updates.dietaryPreferences = [
            ...new Set(payload.dietaryPreferences.map((d) => d.trim().toLowerCase()).filter(Boolean)),
        ].slice(0, 10);
    }
    if (payload.favoriteProductCodes !== undefined) {
        updates.favoriteProductCodes = [
            ...new Set(payload.favoriteProductCodes.map(resolveProductCode).filter(Boolean)),
        ].slice(0, 20);
    }

    if (payload.minBudgetInMinorUnits !== undefined) {
        updates.minBudgetInMinorUnits = payload.minBudgetInMinorUnits;
    } else if (payload.minBudget !== undefined) {
        updates.minBudgetInMinorUnits = payload.minBudget === null ? null : Math.round(payload.minBudget * 100);
    }

    if (payload.maxBudgetInMinorUnits !== undefined) {
        updates.maxBudgetInMinorUnits = payload.maxBudgetInMinorUnits;
    } else if (payload.maxBudget !== undefined) {
        updates.maxBudgetInMinorUnits = payload.maxBudget === null ? null : Math.round(payload.maxBudget * 100);
    }

    const doc = await CustomerPreference.findOneAndUpdate(
        { userId },
        { $set: updates },
        { upsert: true, returnDocument: "after", runValidators: true }
    ).lean();

    return serializePreferences(doc);
}

/**
 * Deletes ONLY the customer's preference record (never touches User or Order records).
 */
async function resetPreferencesForUser(userId) {
    await CustomerPreference.deleteOne({ userId });
    return getDefaultPreferences();
}

module.exports = {
    getDefaultPreferences,
    serializePreferences,
    getPreferencesForUser,
    upsertPreferencesForUser,
    resetPreferencesForUser,
};
