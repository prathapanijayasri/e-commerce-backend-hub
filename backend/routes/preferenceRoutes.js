const express = require("express");
const { z } = require("zod");

const { SUPPORTED_CATEGORIES } = require("../models/CustomerPreference");
const { verifyToken } = require("../middleware/auth");
const { validateBody } = require("../middleware/validate");
const {
    getPreferencesForUser,
    upsertPreferencesForUser,
    resetPreferencesForUser,
} = require("../services/preferenceService");

const router = express.Router();

const updatePreferencesSchema = z
    .object({
        personalizationEnabled: z.boolean().optional(),
        orderHistoryConsent: z.boolean().optional(),
        behavioralConsent: z.boolean().optional(),
        preferredCategories: z
            .array(z.enum(SUPPORTED_CATEGORIES))
            .max(SUPPORTED_CATEGORIES.length)
            .optional(),
        preferredTemperatures: z.array(z.enum(["hot", "cold"])).max(2).optional(),
        preferredFlavors: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
        caffeinePreference: z.enum(["none", "low", "medium", "high", "any"]).optional(),
        minBudget: z.number().finite().nonnegative().max(100000).nullable().optional(),
        maxBudget: z.number().finite().nonnegative().max(100000).nullable().optional(),
        minBudgetInMinorUnits: z.number().int().nonnegative().max(10000000).nullable().optional(),
        maxBudgetInMinorUnits: z.number().int().nonnegative().max(10000000).nullable().optional(),
        dietaryPreferences: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
        favoriteProductCodes: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
    })
    .refine(
        (data) => {
            const min =
                data.minBudgetInMinorUnits !== undefined
                    ? data.minBudgetInMinorUnits
                    : data.minBudget !== undefined && data.minBudget !== null
                    ? Math.round(data.minBudget * 100)
                    : null;
            const max =
                data.maxBudgetInMinorUnits !== undefined
                    ? data.maxBudgetInMinorUnits
                    : data.maxBudget !== undefined && data.maxBudget !== null
                    ? Math.round(data.maxBudget * 100)
                    : null;
            if (min !== null && max !== null && min > max) {
                return false;
            }
            return true;
        },
        { message: "Minimum budget cannot exceed maximum budget." }
    );

router.use(verifyToken);

// GET /api/preferences — strictly scoped to authenticated user
router.get("/", async (req, res, next) => {
    try {
        const prefs = await getPreferencesForUser(req.user.id);
        res.set("Cache-Control", "private, no-store");
        return res.status(200).json(prefs);
    } catch (err) {
        return next(err);
    }
});

// PUT /api/preferences — update or create preferences
router.put("/", validateBody(updatePreferencesSchema), async (req, res, next) => {
    try {
        const prefs = await upsertPreferencesForUser(req.user.id, req.body);
        res.set("Cache-Control", "private, no-store");
        return res.status(200).json({
            message: "Preferences saved successfully.",
            preferences: prefs,
        });
    } catch (err) {
        return next(err);
    }
});

// DELETE /api/preferences — reset preferences only (never deletes account or orders)
router.delete("/", async (req, res, next) => {
    try {
        const defaults = await resetPreferencesForUser(req.user.id);
        res.set("Cache-Control", "private, no-store");
        return res.status(200).json({
            message: "Preferences reset to defaults.",
            preferences: defaults,
        });
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
