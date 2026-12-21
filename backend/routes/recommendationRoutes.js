const express = require("express");
const { z } = require("zod");

const { optionalAuth } = require("../middleware/auth");
const { getRecommendations } = require("../services/recommendationService");

const router = express.Router();

const querySchema = z.object({
    category: z.string().trim().max(60).optional(),
    budget: z.coerce.number().finite().nonnegative().max(100000).optional(),
    budgetExclusive: z.enum(["true", "false"]).optional(),
    temperature: z.enum(["hot", "cold"]).optional(),
    useHistory: z.enum(["true", "false"]).optional(),
    excludeUsual: z.enum(["true", "false"]).optional(),
    limit: z.coerce.number().int().min(1).max(12).optional().default(4),
});

// GET /api/recommendations — guests get cold-start recommendations; invalid JWT returns 401
router.get("/", optionalAuth, async (req, res, next) => {
    try {
        const parsed = querySchema.safeParse(req.query);
        if (!parsed.success) {
            return res.status(400).json({
                message: parsed.error.issues[0]?.message || "Invalid recommendation query.",
                code: "INVALID_QUERY",
            });
        }

        const q = parsed.data;
        const result = await getRecommendations({
            userId: req.user ? req.user.id : null,
            category: q.category,
            budget: q.budget,
            budgetExclusive: q.budgetExclusive === "true",
            temperature: q.temperature,
            useHistory: q.useHistory !== "false",
            excludeUsual: q.excludeUsual === "true",
            limit: q.limit,
        });

        // Always prevent shared proxy caching of recommendation responses
        res.set("Cache-Control", "private, no-store");

        return res.status(200).json(result);
    } catch (err) {
        return next(err);
    }
});

module.exports = router;
