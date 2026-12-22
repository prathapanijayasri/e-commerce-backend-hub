const { AppError } = require("../../middleware/errorHandler");
const {
    getBusinessOverview,
    getOrderTrends,
    getTopProducts,
    getCategoryPerformance,
    getInventoryInsights,
    getCustomerInsights,
    getFulfillmentInsights,
    getCancellationInsights,
} = require("./businessAnalyticsService");

const EXPORT_REPORT_TYPES = Object.freeze([
    "business_overview",
    "order_trends",
    "product_performance",
    "category_performance",
    "inventory_insights",
    "customer_insights",
    "fulfillment_insights",
    "cancellation_insights",
]);

/**
 * Escapes a single CSV cell against:
 * - RFC 4180 delimiters (commas, quotes, CR/LF)
 * - Formula injection (leading =, +, -, @, tab, CR)
 */
function escapeCsvCell(raw) {
    if (raw === null || raw === undefined) return "";
    let str = String(raw);
    if (/^[\s\u0000-\u001F]*[=+\-@]|^[\t\r]/.test(str)) {
        str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
        str = `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function serializeCsv(headers, rows, metadataLines = []) {
    const out = [];
    for (const meta of metadataLines) {
        out.push(meta.map(escapeCsvCell).join(","));
    }
    out.push(headers.map(escapeCsvCell).join(","));
    for (const row of rows) {
        out.push(row.map(escapeCsvCell).join(","));
    }
    return out.join("\r\n");
}

async function generateAnalyticsCsv({ reportType, preset, startDate, endDate, timezone }) {
    if (!EXPORT_REPORT_TYPES.includes(reportType)) {
        throw new AppError(
            400,
            `Unsupported reportType "${reportType}". Allowed: ${EXPORT_REPORT_TYPES.join(", ")}.`,
            "INVALID_REPORT_TYPE"
        );
    }

    const params = { preset, startDate, endDate, timezone };
    let headers = [];
    let rows = [];
    let meta = null;

    if (reportType === "business_overview") {
        const d = await getBusinessOverview(params);
        meta = d;
        headers = ["Metric", "Value", "Unit"];
        rows = [
            ["Total Orders", d.totalOrders, "orders"],
            ["Active Orders", d.activeOrders, "orders"],
            ["Completed Orders", d.completedOrders, "orders"],
            ["Cancelled Orders", d.cancelledOrders, "orders"],
            ["Legacy Unknown Orders", d.legacyUnknownOrders, "orders"],
            ["Demo Orders", d.demoOrders, "orders"],
            ["Ordered Item Units", d.totalOrderedQuantity, "units"],
            ["Unique Ordering Customers", d.uniqueOrderingCustomers, "customers"],
            ["Demo Order Value (NOT Revenue)", d.demoOrderValue, "INR"],
            ["Verified Paid Revenue", d.verifiedPaidRevenue, "INR"],
            ["Average Demo Order Value", d.averageDemoOrderValue ?? "", "INR"],
            ["Cancellation Rate", d.cancellationRate ?? "", "percent"],
            ["Low Demo Stock Products", d.inventory.lowStockDemoProducts, "products"],
        ];
    } else if (reportType === "order_trends") {
        const d = await getOrderTrends(params);
        meta = d;
        headers = ["Bucket", "Total Orders", "Completed", "Cancelled", "Active", "Legacy Unknown", "Ordered Units", "Demo Value (INR)"];
        rows = d.series.map((s) => [
            s.bucket, s.totalOrders, s.completedOrders, s.cancelledOrders,
            s.activeOrders, s.legacyUnknownOrders, s.orderedQuantity, s.demoOrderValue,
        ]);
    } else if (reportType === "product_performance") {
        const d = await getTopProducts({ ...params, limit: 20 });
        meta = d;
        headers = ["Product Code", "Product Name", "Category", "Quantity", "Completed Qty", "Order Count", "Demo Value (INR)"];
        rows = d.items.map((p) => [
            p.productCode, p.name, p.category, p.quantity, p.completedQuantity, p.orderCount, p.demoOrderValue,
        ]);
    } else if (reportType === "category_performance") {
        const d = await getCategoryPerformance(params);
        meta = d;
        headers = ["Category", "Order Count", "Ordered Units", "Completed Units", "Demo Value (INR)", "Share %"];
        rows = d.categories.map((c) => [
            c.category, c.orderCount, c.orderedQuantity, c.completedQuantity, c.demoOrderValue, c.sharePercent ?? "",
        ]);
    } else if (reportType === "inventory_insights") {
        const d = await getInventoryInsights(params);
        meta = d;
        headers = ["Product Code", "Product Name", "Category", "Actual Stock", "Demo Stock", "Threshold", "Demo Status", "Recent Demand Units"];
        rows = d.items.map((i) => [
            i.productCode, i.name, i.category, i.actualStock, i.demoStock,
            i.lowStockThreshold, i.demoInventoryStatus, i.recentDemandUnits,
        ]);
    } else if (reportType === "customer_insights") {
        const d = await getCustomerInsights(params);
        meta = d;
        headers = ["Metric", "Value", "Unit"];
        rows = [
            ["Unique Ordering Customers", d.uniqueOrderingCustomers, "customers"],
            ["Total Orders", d.totalOrders, "orders"],
            ["Average Orders per Customer", d.averageOrdersPerCustomer ?? "", "orders"],
            ["Average Demo Order Value", d.averageDemoOrderValue ?? "", "INR"],
            ["New Ordering Customers", d.newOrderingCustomers, "customers"],
            ["Returning Ordering Customers", d.returningOrderingCustomers, "customers"],
            ["Returning Customer Share", d.returningCustomerSharePercent ?? "", "percent"],
            ["Segment: 1 Order", d.frequencySegments.oneOrder, "customers"],
            ["Segment: 2-3 Orders", d.frequencySegments.twoToThreeOrders, "customers"],
            ["Segment: 4+ Orders", d.frequencySegments.fourOrMoreOrders, "customers"],
        ];
    } else if (reportType === "fulfillment_insights") {
        const d = await getFulfillmentInsights(params);
        meta = d;
        headers = ["Stage", "Average Minutes", "Median Minutes", "Observations"];
        rows = [
            ["Confirmation", d.durationsMinutes.confirmation.average ?? "", d.durationsMinutes.confirmation.median ?? "", d.durationsMinutes.confirmation.observations],
            ["Preparation", d.durationsMinutes.preparation.average ?? "", d.durationsMinutes.preparation.median ?? "", d.durationsMinutes.preparation.observations],
            ["Ready for Pickup", d.durationsMinutes.readyForPickup.average ?? "", d.durationsMinutes.readyForPickup.median ?? "", d.durationsMinutes.readyForPickup.observations],
            ["Completion", d.durationsMinutes.completion.average ?? "", d.durationsMinutes.completion.median ?? "", d.durationsMinutes.completion.observations],
        ];
    } else if (reportType === "cancellation_insights") {
        const d = await getCancellationInsights(params);
        meta = d;
        headers = ["Date", "Cancelled Orders"];
        rows = d.trend.map((t) => [t.date, t.cancelledOrders]);
    }

    const safeRange = `${meta.dateRange.startKey}_to_${meta.dateRange.endInclusiveKey}`;
    const metadataLines = [
        ["Report Type", reportType],
        ["Date Range", `${meta.dateRange.startKey} to ${meta.dateRange.endInclusiveKey}`],
        ["Timezone", meta.dateRange.timezone],
        ["Generated At", meta.generatedAt],
        ["Limitations", (meta.limitations || []).join(" | ")],
        [],
    ];

    return {
        filename: `sip-soothe-${reportType}-${safeRange}.csv`.replace(/[^a-zA-Z0-9._-]/g, "_"),
        csv: serializeCsv(headers, rows, metadataLines),
        generatedAt: meta.generatedAt,
    };
}

module.exports = {
    EXPORT_REPORT_TYPES,
    escapeCsvCell,
    serializeCsv,
    generateAnalyticsCsv,
};
