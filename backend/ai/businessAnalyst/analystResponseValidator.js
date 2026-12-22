/**
 * Grounded response builder & validator for the AI Business Analyst.
 * Generates metric cards, Recharts-ready chart specs, evidence metadata,
 * and advisory recommendations DIRECTLY from validated tool results
 * so numerical cards can never be hallucinated by the LLM.
 */
function buildEvidenceAndArtifacts(toolExecutions, defaultRange) {
    const metrics = [];
    const charts = [];
    const recommendations = [];
    const evidence = [];
    const limitationsSet = new Set();

    toolExecutions.forEach((exec, idx) => {
        if (!exec.ok || !exec.data) return;
        const evId = `E${idx + 1}`;
        const d = exec.data;
        const rangeLabel = d.dateRange
            ? `${d.dateRange.startKey} to ${d.dateRange.endInclusiveKey} (${d.dateRange.timezone})`
            : `${defaultRange.startKey} to ${defaultRange.endInclusiveKey}`;

        evidence.push({
            id: evId,
            tool: exec.toolName,
            dateRange: rangeLabel,
            generatedAt: d.generatedAt || new Date().toISOString(),
            durationMs: exec.durationMs ?? 0,
        });

        for (const lim of d.limitations || []) {
            limitationsSet.add(lim);
        }

        if (exec.toolName === "getBusinessOverview") {
            metrics.push(
                { id: "total_orders", label: "Total Orders", value: d.totalOrders, unit: "orders", evidenceId: evId },
                { id: "completed_orders", label: "Completed Orders", value: d.completedOrders, unit: "orders", evidenceId: evId },
                { id: "demo_order_value", label: "Demo Order Value (NOT Revenue)", value: d.demoOrderValue, unit: "INR", evidenceId: evId },
                { id: "verified_paid_revenue", label: "Verified Paid Revenue", value: d.verifiedPaidRevenue, unit: "INR", evidenceId: evId },
                { id: "low_stock_products", label: "Low Demo Stock", value: d.inventory?.lowStockDemoProducts ?? 0, unit: "products", evidenceId: evId }
            );
            if (d.inventory?.lowStockDemoProducts > 0 || d.inventory?.outOfStockDemoProducts > 0) {
                recommendations.push({
                    title: "Review demo stock replenishment",
                    observation: `${d.inventory.outOfStockDemoProducts} out-of-stock and ${d.inventory.lowStockDemoProducts} low-stock active product(s) in demoStock.`,
                    evidenceId: evId,
                    priority: d.inventory.outOfStockDemoProducts > 0 ? "high" : "medium",
                    limitation: "Advisory only — applies to isolated demoStock, not real merchant inventory.",
                });
            }
        } else if (exec.toolName === "getOrderTrends" && Array.isArray(d.series)) {
            charts.push({
                id: `chart-${evId}`,
                type: "line",
                title: `Order Trend (${d.granularity})`,
                xKey: "bucket",
                series: [
                    { key: "totalOrders", label: "Total Orders" },
                    { key: "completedOrders", label: "Completed" },
                    { key: "cancelledOrders", label: "Cancelled" },
                ],
                data: d.series.map((s) => ({
                    bucket: s.bucket,
                    totalOrders: Number.isFinite(s.totalOrders) ? s.totalOrders : 0,
                    completedOrders: Number.isFinite(s.completedOrders) ? s.completedOrders : 0,
                    cancelledOrders: Number.isFinite(s.cancelledOrders) ? s.cancelledOrders : 0,
                })),
                evidenceId: evId,
            });
        } else if (exec.toolName === "getTopProducts" && Array.isArray(d.items)) {
            charts.push({
                id: `chart-${evId}`,
                type: "bar",
                title: `Top Products (${d.rankBy})`,
                xKey: "name",
                series: [{ key: "quantity", label: "Units Ordered" }],
                data: d.items.map((p) => ({
                    name: p.name,
                    quantity: Number.isFinite(p.quantity) ? p.quantity : 0,
                    demoOrderValue: Number.isFinite(p.demoOrderValue) ? p.demoOrderValue : 0,
                })),
                evidenceId: evId,
            });
            if (d.items.length > 0) {
                recommendations.push({
                    title: "Feature top-performing product",
                    observation: `${d.items[0].name} leads with ${d.items[0].quantity} unit(s) ordered in the selected range.`,
                    evidenceId: evId,
                    priority: "low",
                    limitation: "Based on historical recorded orders; not a sales forecast.",
                });
            }
        } else if (exec.toolName === "getCategoryPerformance" && Array.isArray(d.categories)) {
            charts.push({
                id: `chart-${evId}`,
                type: "pie",
                title: "Category Distribution (Units)",
                xKey: "category",
                series: [{ key: "orderedQuantity", label: "Ordered Units" }],
                data: d.categories.map((c) => ({
                    category: c.category,
                    orderedQuantity: Number.isFinite(c.orderedQuantity) ? c.orderedQuantity : 0,
                })),
                evidenceId: evId,
            });
        } else if (exec.toolName === "getInventoryInsights" && Array.isArray(d.items)) {
            charts.push({
                id: `chart-${evId}`,
                type: "bar",
                title: "Demo Stock vs Recent Demand",
                xKey: "name",
                series: [
                    { key: "demoStock", label: "Demo Stock" },
                    { key: "recentDemandUnits", label: "Recent Demand" },
                ],
                data: d.items.slice(0, 12).map((i) => ({
                    name: i.name,
                    demoStock: Number.isFinite(i.demoStock) ? i.demoStock : 0,
                    recentDemandUnits: Number.isFinite(i.recentDemandUnits) ? i.recentDemandUnits : 0,
                })),
                evidenceId: evId,
            });
            if (d.summary?.replenishmentCandidates > 0) {
                recommendations.push({
                    title: "Replenish high-demand low demo stock",
                    observation: `${d.summary.replenishmentCandidates} product(s) have active recent demand and low or zero demoStock.`,
                    evidenceId: evId,
                    priority: "high",
                    limitation: "Manual admin action required in /admin/inventory.",
                });
            }
        } else if (exec.toolName === "getPeakOrderingHours" && Array.isArray(d.byHour)) {
            charts.push({
                id: `chart-${evId}`,
                type: "bar",
                title: `Orders by Hour (${d.dateRange?.timezone || "Asia/Kolkata"})`,
                xKey: "label",
                series: [{ key: "orderCount", label: "Orders" }],
                data: d.byHour.map((h) => ({
                    label: h.label,
                    orderCount: Number.isFinite(h.orderCount) ? h.orderCount : 0,
                })),
                evidenceId: evId,
            });
        } else if (exec.toolName === "compareBusinessPeriods" && d.metrics) {
            charts.push({
                id: `chart-${evId}`,
                type: "grouped_bar",
                title: "Period Comparison",
                xKey: "metric",
                series: [
                    { key: "previous", label: "Previous Period" },
                    { key: "current", label: "Current Period" },
                ],
                data: [
                    { metric: "Total Orders", previous: d.metrics.totalOrders.previous, current: d.metrics.totalOrders.current },
                    { metric: "Completed", previous: d.metrics.completedOrders.previous, current: d.metrics.completedOrders.current },
                    { metric: "Cancelled", previous: d.metrics.cancelledOrders.previous, current: d.metrics.cancelledOrders.current },
                ],
                evidenceId: evId,
            });
        } else if (exec.toolName === "getCancellationInsights") {
            metrics.push(
                { id: "cancelled_orders", label: "Cancelled Orders", value: d.cancelledOrders, unit: "orders", evidenceId: evId },
                { id: "cancellation_rate", label: "Cancellation Rate", value: d.cancellationRatePercent, unit: "percent", evidenceId: evId }
            );
            if (Array.isArray(d.trend) && d.trend.length > 0) {
                charts.push({
                    id: `chart-${evId}`,
                    type: "line",
                    title: "Cancellation Trend",
                    xKey: "date",
                    series: [{ key: "cancelledOrders", label: "Cancelled Orders" }],
                    data: d.trend,
                    evidenceId: evId,
                });
            }
        }
    });

    return {
        metrics,
        charts,
        recommendations,
        evidence,
        limitations: [...limitationsSet],
    };
}

/**
 * Extracts numeric tokens from model prose and checks whether they are supported
 * by any executed tool result payload. Flags potential unsupported numeric claims.
 */
function findUnsupportedNumbers(text, toolExecutions) {
    if (!text || toolExecutions.length === 0) return [];
    const haystack = JSON.stringify(toolExecutions.filter((e) => e.ok).map((e) => e.data));
    const allowedNumbers = new Set(
        (haystack.match(/-?\d+(?:\.\d+)?/g) || []).map((n) => String(Number(n)))
    );
    // Allow tiny structural numbers like evidence labels, years, dates, top N
    ["0", "1", "2", "3", "4", "5", "7", "10", "24", "30", "100", "2024", "2025", "2026"].forEach((n) =>
        allowedNumbers.add(n)
    );

    const proseWithoutRefs = String(text)
        .replace(/E\d+/g, "")
        .replace(/\d{4}-\d{2}-\d{2}/g, "")
        .replace(/\d{2}:\d{2}/g, "");

    const mentioned = proseWithoutRefs.match(/\d+(?:\.\d+)?/g) || [];
    const unsupported = [];
    for (const raw of mentioned) {
        const normalized = String(Number(raw));
        if (!allowedNumbers.has(normalized)) {
            unsupported.push(raw);
        }
    }
    return [...new Set(unsupported)];
}

function buildDeterministicSummary(toolExecutions, defaultRange) {
    const okExecs = toolExecutions.filter((e) => e.ok && e.data);
    if (okExecs.length === 0) {
        return `No analytics tools returned data for ${defaultRange.startKey} to ${defaultRange.endInclusiveKey} (${defaultRange.timezone}).`;
    }

    const parts = [];
    for (const e of okExecs) {
        const d = e.data;
        if (e.toolName === "getBusinessOverview") {
            parts.push(
                `From ${d.dateRange.startKey} to ${d.dateRange.endInclusiveKey} (${d.dateRange.timezone}), there were ${d.totalOrders} total order(s) (${d.completedOrders} completed, ${d.cancelledOrders} cancelled, ${d.legacyUnknownOrders} legacy unknown). Demo order value was ₹${d.demoOrderValue} (unpaid demo activity, NOT revenue). Verified paid revenue is ₹${d.verifiedPaidRevenue}.`
            );
        } else if (e.toolName === "getTopProducts" && d.items?.length > 0) {
            parts.push(
                `Top products: ${d.items.slice(0, 3).map((p) => `${p.name} (${p.quantity} units)`).join(", ")}.`
            );
        } else if (e.toolName === "getInventoryInsights") {
            parts.push(
                `Demo inventory shows ${d.summary.outOfStockDemo} out-of-stock and ${d.summary.lowStockDemo} low-stock active product(s).`
            );
        } else if (e.toolName === "compareBusinessPeriods") {
            parts.push(
                `Orders changed from ${d.metrics.totalOrders.previous} to ${d.metrics.totalOrders.current} (${d.metrics.totalOrders.percentageChange === null ? "undefined % change from 0 baseline" : `${d.metrics.totalOrders.percentageChange}%`}).`
            );
        } else if (e.toolName === "getCancellationInsights") {
            parts.push(
                `Cancellation rate: ${d.cancellationRatePercent === null ? "unavailable" : `${d.cancellationRatePercent}%`} (${d.cancelledOrders} of ${d.eligibleOrders} eligible orders).`
            );
        } else if (e.toolName === "getCustomerRetention") {
            parts.push(
                `Ordering customers: ${d.totalOrderingCustomers}. Returning customer share is NOT a true cohort retention rate.`
            );
        } else if (e.toolName === "getProductCombinations" && d.combinations?.length > 0) {
            const top = d.combinations[0];
            parts.push(
                `Most frequent pair: ${top.productAName} + ${top.productBName} (${top.coOccurrenceCount} basket(s)).`
            );
        }
    }

    return parts.join(" ") || "Analytics summary generated from verified MongoDB records.";
}

module.exports = {
    buildEvidenceAndArtifacts,
    findUnsupportedNumbers,
    buildDeterministicSummary,
};
