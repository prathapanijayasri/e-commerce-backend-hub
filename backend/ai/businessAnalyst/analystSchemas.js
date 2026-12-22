const { z } = require("zod");
const { SUPPORTED_PRESETS } = require("../../services/analytics/analyticsDateUtils");
const { EXPORT_REPORT_TYPES } = require("../../services/analytics/analyticsExportService");

const dateFilterShape = {
    preset: z.enum(SUPPORTED_PRESETS).optional(),
    startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD").optional(),
    endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD").optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
};

const TOOL_SCHEMAS = Object.freeze({
    getBusinessOverview: z.object(dateFilterShape).strict(),
    getOrderTrends: z
        .object({
            ...dateFilterShape,
            granularity: z.enum(["daily", "weekly", "monthly"]).optional().default("daily"),
        })
        .strict(),
    getTopProducts: z
        .object({
            ...dateFilterShape,
            rankBy: z
                .enum(["quantity", "order_count", "completed_quantity", "demo_value"])
                .optional()
                .default("quantity"),
            limit: z.number().int().min(1).max(20).optional().default(5),
        })
        .strict(),
    getCategoryPerformance: z.object(dateFilterShape).strict(),
    getInventoryInsights: z.object(dateFilterShape).strict(),
    getPeakOrderingHours: z.object(dateFilterShape).strict(),
    getCustomerInsights: z.object(dateFilterShape).strict(),
    getCustomerRetention: z.object(dateFilterShape).strict(),
    getProductCombinations: z
        .object({
            ...dateFilterShape,
            limit: z.number().int().min(1).max(20).optional().default(10),
            minSupportCount: z.number().int().min(1).max(50).optional().default(1),
        })
        .strict(),
    compareBusinessPeriods: z
        .object({
            comparisonPreset: z
                .enum([
                    "last_7d_vs_prev_7d",
                    "last_30d_vs_prev_30d",
                    "this_week_vs_prev_week",
                    "this_month_vs_prev_month",
                    "custom",
                ])
                .optional()
                .default("last_7d_vs_prev_7d"),
            startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
            endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
            timezone: z.string().trim().min(1).max(64).optional(),
        })
        .strict(),
    getFulfillmentInsights: z.object(dateFilterShape).strict(),
    getCancellationInsights: z.object(dateFilterShape).strict(),
});

const analystChatRequestSchema = z
    .object({
        message: z.string().trim().min(1, "Please enter a business question.").max(600),
        dateRange: z
            .object({
                preset: z.enum(SUPPORTED_PRESETS).optional().default("last_30d"),
                startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
                endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
            })
            .strict()
            .optional(),
        timezone: z.string().trim().min(1).max(64).optional(),
        history: z
            .array(
                z
                    .object({
                        role: z.enum(["user", "assistant"]),
                        content: z.string().trim().min(1).max(1000),
                    })
                    .strict()
            )
            .max(10)
            .optional()
            .default([]),
    })
    .strict();

const analystReportQuerySchema = z.object({
    preset: z.enum(SUPPORTED_PRESETS).optional().default("last_30d"),
    startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    granularity: z.enum(["daily", "weekly", "monthly"]).optional().default("daily"),
});

const analystExportQuerySchema = z.object({
    reportType: z.enum(EXPORT_REPORT_TYPES).default("business_overview"),
    preset: z.enum(SUPPORTED_PRESETS).optional().default("last_30d"),
    startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
});

module.exports = {
    TOOL_SCHEMAS,
    analystChatRequestSchema,
    analystReportQuerySchema,
    analystExportQuerySchema,
};
