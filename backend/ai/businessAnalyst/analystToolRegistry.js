const analytics = require("../../services/analytics/businessAnalyticsService");
const { TOOL_SCHEMAS } = require("./analystSchemas");
const { METRIC_DEFINITIONS } = require("../../services/analytics/analyticsMetricDefinitions");

const DATE_PROPERTIES = {
    preset: {
        type: "STRING",
        description: "Date range preset: today, yesterday, last_7d, last_30d, this_week, previous_week, this_month, previous_month, or custom.",
    },
    startDate: { type: "STRING", description: "Start date YYYY-MM-DD (used with custom)." },
    endDate: { type: "STRING", description: "End date YYYY-MM-DD (used with custom)." },
    timezone: { type: "STRING", description: "IANA timezone identifier (default Asia/Kolkata)." },
};

/**
 * 12 strictly READ-ONLY admin analytics tools.
 * Completely separate from the customer AI Barista toolRegistry.
 */
const ANALYST_TOOLS = Object.freeze({
    getBusinessOverview: {
        name: "getBusinessOverview",
        description: "Get overall business KPIs including orders, completed/cancelled/legacy counts, demo order value, verified revenue, and inventory counts.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getBusinessOverview,
        handler: analytics.getBusinessOverview,
        metrics: [
            METRIC_DEFINITIONS.total_orders,
            METRIC_DEFINITIONS.completed_orders,
            METRIC_DEFINITIONS.demo_order_value,
            METRIC_DEFINITIONS.verified_paid_revenue,
        ],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
    getOrderTrends: {
        name: "getOrderTrends",
        description: "Get chronological order and item trends grouped daily, weekly, or monthly with missing buckets filled with zero.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getOrderTrends,
        handler: analytics.getOrderTrends,
        metrics: [METRIC_DEFINITIONS.total_orders, METRIC_DEFINITIONS.demo_order_value],
        parameters: {
            type: "OBJECT",
            properties: {
                ...DATE_PROPERTIES,
                granularity: { type: "STRING", description: "daily, weekly, or monthly." },
            },
        },
    },
    getTopProducts: {
        name: "getTopProducts",
        description: "Get top products ranked by quantity, order_count, completed_quantity, or demo_value using historical price snapshots.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getTopProducts,
        handler: analytics.getTopProducts,
        metrics: [METRIC_DEFINITIONS.total_ordered_quantity, METRIC_DEFINITIONS.demo_order_value],
        parameters: {
            type: "OBJECT",
            properties: {
                ...DATE_PROPERTIES,
                rankBy: { type: "STRING", description: "quantity, order_count, completed_quantity, or demo_value." },
                limit: { type: "INTEGER", description: "Number of products (1-20, default 5)." },
            },
        },
    },
    getCategoryPerformance: {
        name: "getCategoryPerformance",
        description: "Get category-level order counts, quantities, demo order value, and share percentage.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getCategoryPerformance,
        handler: analytics.getCategoryPerformance,
        metrics: [METRIC_DEFINITIONS.total_ordered_quantity, METRIC_DEFINITIONS.demo_order_value],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
    getInventoryInsights: {
        name: "getInventoryInsights",
        description: "Get advisory demoStock vs actual merchant stock levels, low-stock items, out-of-stock items, and recent demand.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getInventoryInsights,
        handler: analytics.getInventoryInsights,
        metrics: [METRIC_DEFINITIONS.low_stock_products],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
    getPeakOrderingHours: {
        name: "getPeakOrderingHours",
        description: "Analyze order creation timestamps by hour of day, day of week, and weekday vs weekend in the business timezone.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getPeakOrderingHours,
        handler: analytics.getPeakOrderingHours,
        metrics: [METRIC_DEFINITIONS.total_orders],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
    getCustomerInsights: {
        name: "getCustomerInsights",
        description: "Get strictly aggregated, anonymized customer metrics (no PII, small-group suppression applied).",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getCustomerInsights,
        handler: analytics.getCustomerInsights,
        metrics: [METRIC_DEFINITIONS.unique_customers, METRIC_DEFINITIONS.repeat_customer_rate],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
    getCustomerRetention: {
        name: "getCustomerRetention",
        description: "Analyze new vs returning customers and explain why returning share differs from cohort retention.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getCustomerRetention,
        handler: analytics.getCustomerRetention,
        metrics: [METRIC_DEFINITIONS.repeat_customer_rate],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
    getProductCombinations: {
        name: "getProductCombinations",
        description: "Analyze frequently co-ordered unordered product pairs with support, confidence, and lift.",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getProductCombinations,
        handler: analytics.getProductCombinations,
        metrics: [METRIC_DEFINITIONS.total_orders],
        parameters: {
            type: "OBJECT",
            properties: {
                ...DATE_PROPERTIES,
                limit: { type: "INTEGER", description: "Max pairs (1-20, default 10)." },
                minSupportCount: { type: "INTEGER", description: "Minimum basket count (default 1)." },
            },
        },
    },
    compareBusinessPeriods: {
        name: "compareBusinessPeriods",
        description: "Compare two business periods (e.g. last_7d_vs_prev_7d, this_week_vs_prev_week, this_month_vs_prev_month).",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.compareBusinessPeriods,
        handler: analytics.compareBusinessPeriods,
        metrics: [METRIC_DEFINITIONS.total_orders, METRIC_DEFINITIONS.demo_order_value],
        parameters: {
            type: "OBJECT",
            properties: {
                comparisonPreset: {
                    type: "STRING",
                    description: "last_7d_vs_prev_7d, last_30d_vs_prev_30d, this_week_vs_prev_week, this_month_vs_prev_month, or custom.",
                },
                startDate: { type: "STRING", description: "Custom current start date YYYY-MM-DD." },
                endDate: { type: "STRING", description: "Custom current end date YYYY-MM-DD." },
                timezone: { type: "STRING", description: "IANA timezone identifier (default Asia/Kolkata)." },
            },
        },
    },
    getFulfillmentInsights: {
        name: "getFulfillmentInsights",
        description: "Analyze order lifecycle counts and actual statusHistory transition durations (average and median minutes).",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getFulfillmentInsights,
        handler: analytics.getFulfillmentInsights,
        metrics: [METRIC_DEFINITIONS.completed_orders],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
    getCancellationInsights: {
        name: "getCancellationInsights",
        description: "Analyze cancelled order count, cancellation rate, daily trend, and product observations (no personal notes).",
        readOnly: true,
        requiredRole: "admin",
        timeoutMs: 10000,
        schema: TOOL_SCHEMAS.getCancellationInsights,
        handler: analytics.getCancellationInsights,
        metrics: [METRIC_DEFINITIONS.cancelled_orders, METRIC_DEFINITIONS.cancellation_rate],
        parameters: { type: "OBJECT", properties: DATE_PROPERTIES },
    },
});

function getAnalystFunctionDeclarations() {
    return Object.values(ANALYST_TOOLS).map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
    }));
}

function getAnalystCapabilities() {
    return {
        agent: "business_analyst",
        readOnly: true,
        requiredRole: "admin",
        tools: Object.values(ANALYST_TOOLS).map((t) => ({
            name: t.name,
            description: t.description,
            readOnly: t.readOnly,
        })),
        limits: {
            maxIterations: 4,
            maxToolCalls: 6,
            maxDateRangeDays: 366,
            defaultTimezone: "Asia/Kolkata",
        },
    };
}

module.exports = {
    ANALYST_TOOLS,
    getAnalystFunctionDeclarations,
    getAnalystCapabilities,
};
