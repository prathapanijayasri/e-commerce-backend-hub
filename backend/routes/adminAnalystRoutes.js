const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { validateBody } = require("../middleware/validate");
const {
    analystChatRequestSchema,
    analystReportQuerySchema,
    analystExportQuerySchema,
} = require("../ai/businessAnalyst/analystSchemas");
const { getAnalystCapabilities } = require("../ai/businessAnalyst/analystToolRegistry");
const { runBusinessAnalyst } = require("../ai/businessAnalyst/analystAgent");
const {
    getBusinessOverview,
    getOrderTrends,
    getTopProducts,
    getCategoryPerformance,
    getInventoryInsights,
    getPeakOrderingHours,
    getCustomerInsights,
    getCustomerRetention,
    getProductCombinations,
    getFulfillmentInsights,
    getCancellationInsights,
} = require("../services/analytics/businessAnalyticsService");
const { generateAnalyticsCsv } = require("../services/analytics/analyticsExportService");
const { METRIC_DEFINITIONS } = require("../services/analytics/analyticsMetricDefinitions");

function createAdminAnalystRoutes({ analystAiClient = null, rateLimitMax = 30 } = {}) {
    const router = express.Router();

    const analystLimiter = rateLimit({
        windowMs: 60 * 1000,
        max: rateLimitMax,
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) =>
            res.status(429).json({
                message: "Too many analyst queries. Please slow down and try again shortly.",
                code: "RATE_LIMIT_EXCEEDED",
            }),
    });

    // GET /api/admin/analyst/capabilities
    router.get("/analyst/capabilities", (req, res) => {
        return res.status(200).json({
            ...getAnalystCapabilities(),
            metrics: Object.values(METRIC_DEFINITIONS),
        });
    });

    // POST /api/admin/analyst/chat
    router.post(
        "/analyst/chat",
        analystLimiter,
        validateBody(analystChatRequestSchema),
        async (req, res, next) => {
            try {
                const result = await runBusinessAnalyst({
                    message: req.body.message,
                    dateRangeInput: req.body.dateRange,
                    timezone: req.body.timezone,
                    history: req.body.history,
                    user: req.user,
                    requestId: req.adminRequestId,
                    aiClient: analystAiClient,
                });
                return res.status(200).json(result);
            } catch (err) {
                return next(err);
            }
        }
    );

    // GET /api/admin/analytics/report — deterministic full report snapshot
    router.get("/analytics/report", async (req, res, next) => {
        try {
            const parsed = analystReportQuerySchema.safeParse(req.query);
            if (!parsed.success) {
                return res.status(400).json({
                    message: "Invalid analytics report query.",
                    code: "INVALID_QUERY",
                });
            }
            const params = {
                preset: parsed.data.preset,
                startDate: parsed.data.startDate,
                endDate: parsed.data.endDate,
                timezone: parsed.data.timezone,
            };

            const [
                overview,
                orderTrends,
                topProducts,
                categoryPerformance,
                inventoryInsights,
                peakOrderingHours,
                customerInsights,
                customerRetention,
                productCombinations,
                fulfillmentInsights,
                cancellationInsights,
            ] = await Promise.all([
                getBusinessOverview(params),
                getOrderTrends({ ...params, granularity: parsed.data.granularity }),
                getTopProducts({ ...params, limit: 10 }),
                getCategoryPerformance(params),
                getInventoryInsights(params),
                getPeakOrderingHours(params),
                getCustomerInsights(params),
                getCustomerRetention(params),
                getProductCombinations({ ...params, limit: 10 }),
                getFulfillmentInsights(params),
                getCancellationInsights(params),
            ]);

            return res.status(200).json({
                overview,
                orderTrends,
                topProducts,
                categoryPerformance,
                inventoryInsights,
                peakOrderingHours,
                customerInsights,
                customerRetention,
                productCombinations,
                fulfillmentInsights,
                cancellationInsights,
            });
        } catch (err) {
            return next(err);
        }
    });

    // GET /api/admin/analytics/export — formula-safe CSV export (zero PII)
    router.get("/analytics/export", async (req, res, next) => {
        try {
            const parsed = analystExportQuerySchema.safeParse(req.query);
            if (!parsed.success) {
                return res.status(400).json({
                    message: "Invalid export query parameters.",
                    code: "INVALID_QUERY",
                });
            }
            const { filename, csv } = await generateAnalyticsCsv(parsed.data);
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
            res.setHeader("X-Content-Type-Options", "nosniff");
            return res.status(200).send(csv);
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

module.exports = {
    createAdminAnalystRoutes,
};
