const Order = require("../../models/Order");
const Product = require("../../models/Product");
const InventoryMovement = require("../../models/InventoryMovement");
const {
    resolveAnalyticsDateRange,
    generateDateBuckets,
    addLocalDays,
    localMidnightToUtc,
    formatLocalDateKey,
} = require("./analyticsDateUtils");
const {
    DEFAULT_ANALYTICAL_LOW_STOCK_THRESHOLD,
    MIN_CUSTOMER_SEGMENT_SIZE,
    MAX_BASKET_ITEMS,
    AGGREGATION_MAX_TIME_MS,
} = require("./analyticsMetricDefinitions");

const ACTIVE_STATUSES = ["placed", "confirmed", "preparing", "ready_for_pickup"];
const KNOWN_STATUSES = [...ACTIVE_STATUSES, "completed", "cancelled"];
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const APPROVED_CUSTOMER_CALENDAR_PRESETS = new Set(["previous_week", "previous_month"]);
const OVERLAPPING_RANGE_MARKER = "unavailable_overlapping_range";

function isSafeCustomerDisclosureRange(range) {
    return Boolean(
        range &&
            APPROVED_CUSTOMER_CALENDAR_PRESETS.has(range.preset) &&
            !range.isPartialPeriod
    );
}

function minorUnitsExpr(docPrefix = "$") {
    return {
        $ifNull: [
            `${docPrefix}totalInMinorUnits`,
            { $multiply: [{ $ifNull: [`${docPrefix}total`, 0] }, 100] },
        ],
    };
}

function itemLineMinorExpr() {
    return {
        $ifNull: [
            "$items.lineTotalInMinorUnits",
            {
                $multiply: [
                    { $ifNull: ["$items.price", 0] },
                    { $ifNull: ["$items.quantity", 0] },
                    100,
                ],
            },
        ],
    };
}

function buildRangeMeta(range) {
    return {
        preset: range.preset,
        start: range.start.toISOString(),
        endExclusive: range.endExclusive.toISOString(),
        startKey: range.startKey,
        endInclusiveKey: range.endInclusiveKey,
        days: range.days,
        timezone: range.timezone,
        weekStart: range.weekStart,
        isPartialPeriod: range.isPartialPeriod,
    };
}

function pct(num, den) {
    if (!den || den <= 0 || !Number.isFinite(num)) return null;
    return Math.round((num / den) * 1000) / 10;
}

/**
 * Complementary small-group suppression helper:
 * - If total < minGroupSize (and > 0), or ANY non-zero bucket in a partition is < minGroupSize,
 *   suppresses the ENTIRE partition so masked values cannot be reconstructed by subtraction.
 */
function suppressCustomerCount(count, minSize = MIN_CUSTOMER_SEGMENT_SIZE) {
    return count > 0 && count < minSize ? "suppressed_small_group" : count;
}

function suppressPartition(record, minSize = MIN_CUSTOMER_SEGMENT_SIZE) {
    const entries = Object.entries(record);
    const hasSmall = entries.some(([, v]) => v > 0 && v < minSize);
    if (!hasSmall) {
        return { suppressed: false, values: { ...record } };
    }
    const values = {};
    for (const [k, v] of entries) {
        values[k] = v === 0 ? 0 : "suppressed_small_group";
    }
    return { suppressed: true, values };
}

function median(values) {
    if (!Array.isArray(values) || values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
        ? Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10
        : Math.round(sorted[mid] * 10) / 10;
}

function safeAvg(values) {
    if (!Array.isArray(values) || values.length === 0) return null;
    const sum = values.reduce((acc, v) => acc + v, 0);
    return Math.round((sum / values.length) * 10) / 10;
}

function dateMatch(range) {
    return { createdAt: { $gte: range.start, $lt: range.endExclusive } };
}

/**
 * 1. Business Overview
 */
async function getBusinessOverview(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    const [orderAgg, invAgg] = await Promise.all([
        Order.aggregate(
            [
                { $match: dateMatch(range) },
                {
                    $group: {
                        _id: null,
                        totalOrders: { $sum: 1 },
                        activeOrders: { $sum: { $cond: [{ $in: ["$status", ACTIVE_STATUSES] }, 1, 0] } },
                        completedOrders: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
                        cancelledOrders: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
                        legacyUnknownOrders: {
                            $sum: { $cond: [{ $not: [{ $in: ["$status", KNOWN_STATUSES] }] }, 1, 0] },
                        },
                        demoOrders: { $sum: { $cond: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, 1, 0] } },
                        demoNonCancelledOrders: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            { $eq: ["$paymentStatus", "demo_unpaid"] },
                                            { $ne: ["$status", "cancelled"] },
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                        demoOrderValueMinor: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            { $eq: ["$paymentStatus", "demo_unpaid"] },
                                            { $ne: ["$status", "cancelled"] },
                                        ],
                                    },
                                    minorUnitsExpr("$"),
                                    0,
                                ],
                            },
                        },
                        verifiedPaidOrders: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
                        verifiedPaidRevenueMinor: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            { $eq: ["$paymentStatus", "paid"] },
                                            { $ne: ["$status", "cancelled"] },
                                        ],
                                    },
                                    minorUnitsExpr("$"),
                                    0,
                                ],
                            },
                        },
                        testModeOrders: {
                            $sum: {
                                $cond: [
                                    {
                                        $in: [
                                            "$paymentStatus",
                                            ["test_paid", "test_refund_pending", "test_partially_refunded", "test_refunded"],
                                        ],
                                    },
                                    1,
                                    0,
                                ],
                            },
                        },
                        simulatedTestPaymentValueMinor: {
                            $sum: {
                                $cond: [
                                    {
                                        $and: [
                                            {
                                                $in: [
                                                    "$paymentStatus",
                                                    ["test_paid", "test_refund_pending", "test_partially_refunded", "test_refunded"],
                                                ],
                                            },
                                            { $ne: ["$status", "cancelled"] },
                                        ],
                                    },
                                    minorUnitsExpr("$"),
                                    0,
                                ],
                            },
                        },
                        totalOrderedQuantity: {
                            $sum: {
                                $cond: [
                                    { $ne: ["$status", "cancelled"] },
                                    {
                                        $reduce: {
                                            input: { $ifNull: ["$items", []] },
                                            initialValue: 0,
                                            in: { $add: ["$$value", { $ifNull: ["$$this.quantity", 0] }] },
                                        },
                                    },
                                    0,
                                ],
                            },
                        },
                        uniqueCustomerIds: { $addToSet: "$userId" },
                    },
                },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        Product.aggregate(
            [
                { $match: { productCode: { $exists: true, $type: "string", $ne: "" }, status: "active" } },
                {
                    $project: {
                        demoStock: { $ifNull: ["$demoStock", 0] },
                        isAvailable: { $ifNull: ["$isAvailable", false] },
                        threshold: { $ifNull: ["$lowStockThreshold", DEFAULT_ANALYTICAL_LOW_STOCK_THRESHOLD] },
                    },
                },
                {
                    $group: {
                        _id: null,
                        activeProducts: { $sum: 1 },
                        availableProducts: { $sum: { $cond: [{ $and: ["$isAvailable", { $gt: ["$demoStock", 0] }] }, 1, 0] } },
                        outOfStockDemoProducts: { $sum: { $cond: [{ $eq: ["$demoStock", 0] }, 1, 0] } },
                        lowStockDemoProducts: {
                            $sum: {
                                $cond: [
                                    { $and: [{ $gt: ["$demoStock", 0] }, { $lte: ["$demoStock", "$threshold"] }] },
                                    1,
                                    0,
                                ],
                            },
                        },
                    },
                },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
    ]);

    const o = orderAgg[0] || {
        totalOrders: 0,
        activeOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        legacyUnknownOrders: 0,
        demoOrders: 0,
        demoNonCancelledOrders: 0,
        demoOrderValueMinor: 0,
        verifiedPaidOrders: 0,
        verifiedPaidRevenueMinor: 0,
        totalOrderedQuantity: 0,
        uniqueCustomerIds: [],
    };
    const inv = invAgg[0] || {
        activeProducts: 0,
        availableProducts: 0,
        outOfStockDemoProducts: 0,
        lowStockDemoProducts: 0,
    };

    const avgDemoOrderValue =
        o.demoNonCancelledOrders > 0
            ? Math.round(o.demoOrderValueMinor / o.demoNonCancelledOrders) / 100
            : null;
    const eligibleForCancel = o.totalOrders - o.legacyUnknownOrders;

    return {
        dateRange: buildRangeMeta(range),
        currency: "INR",
        totalOrders: o.totalOrders,
        activeOrders: o.activeOrders,
        completedOrders: o.completedOrders,
        cancelledOrders: o.cancelledOrders,
        legacyUnknownOrders: o.legacyUnknownOrders,
        demoOrders: o.demoOrders,
        verifiedPaidOrders: o.verifiedPaidOrders,
        totalOrderedQuantity: o.totalOrderedQuantity,
        uniqueOrderingCustomers: isSafeCustomerDisclosureRange(range)
            ? suppressCustomerCount(
                  Array.isArray(o.uniqueCustomerIds) ? o.uniqueCustomerIds.filter(Boolean).length : 0
              )
            : OVERLAPPING_RANGE_MARKER,
        demoOrderValueMinor: o.demoOrderValueMinor,
        demoOrderValue: o.demoOrderValueMinor / 100,
        testModeOrders: o.testModeOrders || 0,
        simulatedTestPaymentValueMinor: o.simulatedTestPaymentValueMinor || 0,
        simulatedTestPaymentValue: (o.simulatedTestPaymentValueMinor || 0) / 100,
        verifiedPaidRevenueMinor: o.verifiedPaidRevenueMinor,
        verifiedPaidRevenue: o.verifiedPaidRevenueMinor / 100,
        averageDemoOrderValue: avgDemoOrderValue,
        cancellationRate: pct(o.cancelledOrders, eligibleForCancel),
        inventory: inv,
        dataCompleteness: {
            includedCategories: ["demo_unpaid", ...(o.verifiedPaidOrders > 0 ? ["paid"] : [])],
            excludedFromRevenue: ["demo_unpaid", "legacy_unverified"],
            excludedLegacyUnknownCount: o.legacyUnknownOrders,
            hasVerifiedLivePayments: o.verifiedPaidOrders > 0,
        },
        limitations: [
            "Demo order value represents unpaid demo checkout activity, NOT real revenue.",
            ...(o.verifiedPaidOrders === 0 ? ["No verified paid live payment records exist; verifiedPaidRevenue is 0."] : []),
            ...(o.legacyUnknownOrders > 0 ? [`${o.legacyUnknownOrders} legacy order(s) lack fulfillment/payment status and are excluded from status rates.`] : []),
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 2. Order Trends (daily / weekly / monthly with zero-filled buckets)
 */
async function getOrderTrends({ granularity = "daily", ...dateParams } = {}) {
    const validGranularity = ["daily", "weekly", "monthly"].includes(granularity) ? granularity : "daily";
    const range = resolveAnalyticsDateRange(dateParams);

    const rows = await Order.aggregate(
        [
            { $match: dateMatch(range) },
            {
                $project: {
                    createdAt: 1,
                    status: 1,
                    paymentStatus: 1,
                    valueMinor: minorUnitsExpr("$"),
                    itemQty: {
                        $reduce: {
                            input: { $ifNull: ["$items", []] },
                            initialValue: 0,
                            in: { $add: ["$$value", { $ifNull: ["$$this.quantity", 0] }] },
                        },
                    },
                    localDate: {
                        $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: range.timezone },
                    },
                },
            },
            {
                $group: {
                    _id: "$localDate",
                    totalOrders: { $sum: 1 },
                    completedOrders: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
                    cancelledOrders: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
                    activeOrders: { $sum: { $cond: [{ $in: ["$status", ACTIVE_STATUSES] }, 1, 0] } },
                    legacyUnknownOrders: {
                        $sum: { $cond: [{ $not: [{ $in: ["$status", KNOWN_STATUSES] }] }, 1, 0] },
                    },
                    orderedQuantity: { $sum: { $cond: [{ $ne: ["$status", "cancelled"] }, "$itemQty", 0] } },
                    demoOrderValueMinor: {
                        $sum: {
                            $cond: [
                                { $and: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, { $ne: ["$status", "cancelled"] }] },
                                "$valueMinor",
                                0,
                            ],
                        },
                    },
                },
            },
            { $sort: { _id: 1 } },
        ],
        { maxTimeMS: AGGREGATION_MAX_TIME_MS }
    );

    const aggregated = new Map();
    for (const row of rows) {
        let bucket = row._id;
        if (validGranularity === "monthly") {
            bucket = row._id.slice(0, 7);
        } else if (validGranularity === "weekly") {
            const [y, m, d] = row._id.split("-").map(Number);
            const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
            const diffFromMonday = dow === 0 ? 6 : dow - 1;
            bucket = addLocalDays(row._id, -diffFromMonday);
        }
        const cur = aggregated.get(bucket) || {
            bucket,
            totalOrders: 0,
            completedOrders: 0,
            cancelledOrders: 0,
            activeOrders: 0,
            legacyUnknownOrders: 0,
            orderedQuantity: 0,
            demoOrderValueMinor: 0,
        };
        cur.totalOrders += row.totalOrders;
        cur.completedOrders += row.completedOrders;
        cur.cancelledOrders += row.cancelledOrders;
        cur.activeOrders += row.activeOrders;
        cur.legacyUnknownOrders += row.legacyUnknownOrders;
        cur.orderedQuantity += row.orderedQuantity;
        cur.demoOrderValueMinor += row.demoOrderValueMinor;
        aggregated.set(bucket, cur);
    }

    const expectedBuckets = generateDateBuckets(range, validGranularity);
    const series = expectedBuckets.map((bucket) => {
        const entry = aggregated.get(bucket);
        return entry
            ? { ...entry, demoOrderValue: entry.demoOrderValueMinor / 100 }
            : {
                  bucket,
                  totalOrders: 0,
                  completedOrders: 0,
                  cancelledOrders: 0,
                  activeOrders: 0,
                  legacyUnknownOrders: 0,
                  orderedQuantity: 0,
                  demoOrderValueMinor: 0,
                  demoOrderValue: 0,
              };
    });

    return {
        dateRange: buildRangeMeta(range),
        granularity: validGranularity,
        currency: "INR",
        series,
        totalBuckets: series.length,
        limitations: [
            "Missing time buckets are filled with 0 to indicate no recorded activity.",
            "Demo order value is unpaid test activity, not real revenue.",
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 3. Top Products (historical order item snapshots only; never uses today's price)
 */
async function getTopProducts({ rankBy = "quantity", limit = 5, ...dateParams } = {}) {
    const range = resolveAnalyticsDateRange(dateParams);
    const boundedLimit = Math.min(Math.max(Number(limit) || 5, 1), 20);
    const allowedRankBy = ["quantity", "order_count", "completed_quantity", "demo_value"];
    const sortKey = allowedRankBy.includes(rankBy) ? rankBy : "quantity";

    const [rows, excludedRes] = await Promise.all([
        Order.aggregate(
            [
                { $match: dateMatch(range) },
                { $unwind: "$items" },
                {
                    $match: {
                        $or: [
                            { "items.productCode": { $exists: true, $type: "string", $ne: "" } },
                            { "items.id": { $exists: true, $type: "string", $ne: "" } },
                        ],
                    },
                },
                {
                    $group: {
                        _id: { $toLower: { $ifNull: ["$items.productCode", "$items.id"] } },
                        name: { $last: "$items.name" },
                        category: { $last: { $ifNull: ["$items.category", null] } },
                        quantity: {
                            $sum: { $cond: [{ $ne: ["$status", "cancelled"] }, { $ifNull: ["$items.quantity", 0] }, 0] },
                        },
                        completedQuantity: {
                            $sum: { $cond: [{ $eq: ["$status", "completed"] }, { $ifNull: ["$items.quantity", 0] }, 0] },
                        },
                        orderIds: { $addToSet: "$_id" },
                        demoOrderValueMinor: {
                            $sum: {
                                $cond: [
                                    { $and: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, { $ne: ["$status", "cancelled"] }] },
                                    itemLineMinorExpr(),
                                    0,
                                ],
                            },
                        },
                    },
                },
                {
                    $lookup: {
                        from: "products",
                        localField: "_id",
                        foreignField: "productCode",
                        as: "productDoc",
                    },
                },
                {
                    $project: {
                        productCode: "$_id",
                        name: { $ifNull: ["$name", "$_id"] },
                        category: {
                            $ifNull: [
                                "$category",
                                { $ifNull: [{ $arrayElemAt: ["$productDoc.category", 0] }, "Unknown"] },
                            ],
                        },
                        quantity: 1,
                        completedQuantity: 1,
                        orderCount: { $size: "$orderIds" },
                        demoOrderValueMinor: 1,
                    },
                },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        Order.countDocuments({
            ...dateMatch(range),
            $or: [{ items: { $exists: false } }, { items: { $size: 0 } }],
        }),
    ]);

    const sorted = rows
        .map((r) => ({
            productCode: r.productCode,
            name: r.name,
            category: r.category,
            quantity: r.quantity,
            completedQuantity: r.completedQuantity,
            orderCount: r.orderCount,
            demoOrderValueMinor: r.demoOrderValueMinor,
            demoOrderValue: r.demoOrderValueMinor / 100,
        }))
        .sort((a, b) => {
            const metricDiff =
                sortKey === "order_count"
                    ? b.orderCount - a.orderCount
                    : sortKey === "completed_quantity"
                    ? b.completedQuantity - a.completedQuantity
                    : sortKey === "demo_value"
                    ? b.demoOrderValueMinor - a.demoOrderValueMinor
                    : b.quantity - a.quantity;
            if (metricDiff !== 0) return metricDiff;
            return a.productCode.localeCompare(b.productCode);
        })
        .slice(0, boundedLimit);

    return {
        dateRange: buildRangeMeta(range),
        rankBy: sortKey,
        limit: boundedLimit,
        currency: "INR",
        items: sorted,
        excludedEmptyOrders: excludedRes,
        limitations: [
            "Values use historical order item price snapshots rather than current catalog prices.",
            "Current product category is used as a fallback when historical category snapshot is absent.",
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 4. Category Performance
 */
async function getCategoryPerformance(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    const rows = await Order.aggregate(
        [
            { $match: dateMatch(range) },
            { $unwind: "$items" },
            {
                $addFields: {
                    resolvedCode: { $toLower: { $ifNull: ["$items.productCode", "$items.id"] } },
                },
            },
            {
                $lookup: {
                    from: "products",
                    localField: "resolvedCode",
                    foreignField: "productCode",
                    as: "productDoc",
                },
            },
            {
                $group: {
                    _id: {
                        $ifNull: [
                            "$items.category",
                            { $ifNull: [{ $arrayElemAt: ["$productDoc.category", 0] }, "Unknown"] },
                        ],
                    },
                    orderIds: { $addToSet: "$_id" },
                    orderedQuantity: {
                        $sum: { $cond: [{ $ne: ["$status", "cancelled"] }, { $ifNull: ["$items.quantity", 0] }, 0] },
                    },
                    completedQuantity: {
                        $sum: { $cond: [{ $eq: ["$status", "completed"] }, { $ifNull: ["$items.quantity", 0] }, 0] },
                    },
                    demoOrderValueMinor: {
                        $sum: {
                            $cond: [
                                { $and: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, { $ne: ["$status", "cancelled"] }] },
                                itemLineMinorExpr(),
                                0,
                            ],
                        },
                    },
                },
            },
            { $sort: { orderedQuantity: -1, _id: 1 } },
        ],
        { maxTimeMS: AGGREGATION_MAX_TIME_MS }
    );

    const totalQty = rows.reduce((s, r) => s + r.orderedQuantity, 0);
    const categories = rows.map((r) => ({
        category: r._id || "Unknown",
        orderCount: Array.isArray(r.orderIds) ? r.orderIds.length : 0,
        orderedQuantity: r.orderedQuantity,
        completedQuantity: r.completedQuantity,
        demoOrderValueMinor: r.demoOrderValueMinor,
        demoOrderValue: r.demoOrderValueMinor / 100,
        sharePercent: pct(r.orderedQuantity, totalQty),
    }));

    return {
        dateRange: buildRangeMeta(range),
        currency: "INR",
        denominatorQuantity: totalQty,
        categories,
        limitations: [
            "Current catalog category is used as fallback when historical category snapshots are missing; unmatched items appear under Unknown.",
            "sharePercent is calculated as category orderedQuantity / total orderedQuantity (null when denominator is 0).",
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 5. Inventory Intelligence (strict stock vs demoStock separation; advisory only)
 */
async function getInventoryInsights(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    const [products, demandRows, movementRows] = await Promise.all([
        Product.find({ productCode: { $exists: true, $type: "string", $ne: "" }, status: "active" })
            .select("productCode name category stock demoStock lowStockThreshold isAvailable")
            .sort({ demoStock: 1, name: 1 })
            .lean(),
        Order.aggregate(
            [
                { $match: { ...dateMatch(range), status: { $ne: "cancelled" } } },
                { $unwind: "$items" },
                {
                    $group: {
                        _id: { $toLower: { $ifNull: ["$items.productCode", "$items.id"] } },
                        recentDemandUnits: { $sum: { $ifNull: ["$items.quantity", 0] } },
                    },
                },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        InventoryMovement.aggregate(
            [
                { $match: { createdAt: { $gte: range.start, $lt: range.endExclusive } } },
                {
                    $group: {
                        _id: { productCode: "$productCode", pool: "$inventoryPool" },
                        netChange: { $sum: "$quantityChange" },
                        movementCount: { $sum: 1 },
                    },
                },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
    ]);

    const demandMap = new Map(demandRows.map((d) => [d._id, d.recentDemandUnits]));
    const movementMap = new Map();
    for (const m of movementRows) {
        const key = `${m._id.productCode}:${m._id.pool}`;
        movementMap.set(key, { netChange: m.netChange, movementCount: m.movementCount });
    }

    const items = products.map((p) => {
        const demoStock = Number(p.demoStock ?? 0);
        const actualStock = Number(p.stock ?? 0);
        const hasConfiguredThreshold = typeof p.lowStockThreshold === "number" && p.lowStockThreshold >= 0;
        const threshold = hasConfiguredThreshold ? p.lowStockThreshold : DEFAULT_ANALYTICAL_LOW_STOCK_THRESHOLD;
        const demoStatus = demoStock === 0 ? "out_of_stock" : demoStock <= threshold ? "low_stock" : "in_stock";
        const recentDemandUnits = demandMap.get(p.productCode) || 0;
        return {
            productCode: p.productCode,
            name: p.name,
            category: p.category || "Unknown",
            actualStock,
            demoStock,
            isAvailable: Boolean(p.isAvailable),
            lowStockThreshold: threshold,
            thresholdSource: hasConfiguredThreshold ? "configured" : "analytical_default",
            demoInventoryStatus: demoStatus,
            recentDemandUnits,
            demoMovements: movementMap.get(`${p.productCode}:demo`) || { netChange: 0, movementCount: 0 },
            merchantMovements: movementMap.get(`${p.productCode}:merchant`) || { netChange: 0, movementCount: 0 },
            replenishmentCandidate: demoStatus !== "in_stock" && recentDemandUnits > 0,
        };
    });

    return {
        dateRange: buildRangeMeta(range),
        inventoryPoolFocus: "demoStock",
        summary: {
            totalActiveProducts: items.length,
            outOfStockDemo: items.filter((i) => i.demoInventoryStatus === "out_of_stock").length,
            lowStockDemo: items.filter((i) => i.demoInventoryStatus === "low_stock").length,
            highDemandProducts: items.filter((i) => i.recentDemandUnits >= 5).length,
            replenishmentCandidates: items.filter((i) => i.replenishmentCandidate).length,
        },
        items,
        limitations: [
            "Inventory recommendations are advisory only and target demoStock. Zero actual merchant stock is expected in demo mode.",
            `Products without a configured threshold use an analytical default of ${DEFAULT_ANALYTICAL_LOW_STOCK_THRESHOLD} units without modifying product records.`,
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 6. Peak Ordering Hours
 */
async function getPeakOrderingHours(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    const [hourRows, dayRows, missingTimestampCount] = await Promise.all([
        Order.aggregate(
            [
                { $match: { ...dateMatch(range), createdAt: { $gte: range.start, $lt: range.endExclusive, $type: "date" } } },
                { $group: { _id: { $hour: { date: "$createdAt", timezone: range.timezone } }, orderCount: { $sum: 1 } } },
                { $sort: { _id: 1 } },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        Order.aggregate(
            [
                { $match: { ...dateMatch(range), createdAt: { $gte: range.start, $lt: range.endExclusive, $type: "date" } } },
                { $group: { _id: { $dayOfWeek: { date: "$createdAt", timezone: range.timezone } }, orderCount: { $sum: 1 } } },
                { $sort: { _id: 1 } },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        Order.countDocuments({
            $or: [{ createdAt: { $exists: false } }, { createdAt: null }],
        }),
    ]);

    const totalOrders = hourRows.reduce((s, r) => s + r.orderCount, 0);
    const hourMap = new Map(hourRows.map((r) => [r._id, r.orderCount]));
    const byHour = Array.from({ length: 24 }, (_, hour) => {
        const orderCount = hourMap.get(hour) || 0;
        return {
            hour,
            label: `${String(hour).padStart(2, "0")}:00`,
            orderCount,
            sharePercent: pct(orderCount, totalOrders),
        };
    });

    const dayMap = new Map(dayRows.map((r) => [r._id - 1, r.orderCount])); // Mongo $dayOfWeek: 1=Sun..7=Sat
    const byDayOfWeek = DAY_LABELS.map((label, idx) => {
        const orderCount = dayMap.get(idx) || 0;
        return { dayIndex: idx, label, orderCount, sharePercent: pct(orderCount, totalOrders) };
    });

    const weekendOrders = byDayOfWeek
        .filter((d) => d.dayIndex === 0 || d.dayIndex === 6)
        .reduce((s, d) => s + d.orderCount, 0);
    const weekdayOrders = totalOrders - weekendOrders;

    return {
        dateRange: buildRangeMeta(range),
        sampleSize: totalOrders,
        excludedMissingTimestamps: missingTimestampCount,
        byHour,
        byDayOfWeek,
        weekdayVsWeekend: {
            weekdayOrders,
            weekdaySharePercent: pct(weekdayOrders, totalOrders),
            weekendOrders,
            weekendSharePercent: pct(weekendOrders, totalOrders),
        },
        limitations: [
            `Grouped using order createdAt timestamps in ${range.timezone}.`,
            ...(totalOrders < 10 ? ["Small sample size; observed peaks should not be treated as predictive guarantees."] : []),
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 7. Customer Insights (STRICTLY AGGREGATED — zero PII, small-group suppression)
 */
async function getCustomerInsights(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    if (!isSafeCustomerDisclosureRange(range)) {
        return {
            dateRange: buildRangeMeta(range),
            currency: "INR",
            uniqueOrderingCustomers: OVERLAPPING_RANGE_MARKER,
            totalOrders: null,
            averageOrdersPerCustomer: null,
            averageDemoOrderValue: null,
            newOrderingCustomers: OVERLAPPING_RANGE_MARKER,
            returningOrderingCustomers: OVERLAPPING_RANGE_MARKER,
            returningCustomerSharePercent: null,
            frequencySegments: {
                minimumGroupSize: MIN_CUSTOMER_SEGMENT_SIZE,
                oneOrder: OVERLAPPING_RANGE_MARKER,
                twoToThreeOrders: OVERLAPPING_RANGE_MARKER,
                fourOrMoreOrders: OVERLAPPING_RANGE_MARKER,
            },
            privacyPolicy: {
                minimumGroupSize: MIN_CUSTOMER_SEGMENT_SIZE,
                complementarySuppressionApplied: true,
                restrictedDateRange: true,
                allowedPresets: [...APPROVED_CUSTOMER_CALENDAR_PRESETS],
            },
            dataStatus: "restricted_date_range",
            limitations: [
                "Customer-sensitive aggregate metrics are restricted to fixed, completed, non-overlapping calendar periods (previous_week or previous_month) to reduce overlapping-range differencing risk.",
                "Not a formal differential privacy guarantee; rolling/custom ranges return unavailable instead of zero.",
            ],
            generatedAt: new Date().toISOString(),
        };
    }

    const [inRangeAgg, priorCustomerIds] = await Promise.all([
        Order.aggregate(
            [
                { $match: dateMatch(range) },
                {
                    $group: {
                        _id: "$userId",
                        orderCount: { $sum: 1 },
                        demoValueMinor: {
                            $sum: {
                                $cond: [
                                    { $and: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, { $ne: ["$status", "cancelled"] }] },
                                    minorUnitsExpr("$"),
                                    0,
                                ],
                            },
                        },
                    },
                },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        Order.distinct("userId", { createdAt: { $lt: range.start } }),
    ]);

    const priorSet = new Set(priorCustomerIds.map((id) => String(id)));
    const uniqueCustomers = inRangeAgg.length;
    const totalOrders = inRangeAgg.reduce((s, c) => s + c.orderCount, 0);
    const totalValueMinor = inRangeAgg.reduce((s, c) => s + c.demoValueMinor, 0);

    let newCustomers = 0;
    let returningCustomers = 0;
    let seg1 = 0;
    let seg2to3 = 0;
    let seg4plus = 0;

    for (const c of inRangeAgg) {
        if (priorSet.has(String(c._id))) returningCustomers += 1;
        else newCustomers += 1;

        if (c.orderCount === 1) seg1 += 1;
        else if (c.orderCount <= 3) seg2to3 += 1;
        else seg4plus += 1;
    }

    const totalBelowThreshold = uniqueCustomers > 0 && uniqueCustomers < MIN_CUSTOMER_SEGMENT_SIZE;
    const newRet = suppressPartition({ newCustomers, returningCustomers });
    const freqSegs = suppressPartition({
        oneOrder: seg1,
        twoToThreeOrders: seg2to3,
        fourOrMoreOrders: seg4plus,
    });

    const suppressAll = totalBelowThreshold;

    return {
        dateRange: buildRangeMeta(range),
        currency: "INR",
        uniqueOrderingCustomers: suppressAll ? "suppressed_small_group" : uniqueCustomers,
        totalOrders,
        averageOrdersPerCustomer: suppressAll
            ? null
            : uniqueCustomers > 0
            ? Math.round((totalOrders / uniqueCustomers) * 100) / 100
            : null,
        averageDemoOrderValue: totalOrders > 0 ? Math.round(totalValueMinor / totalOrders) / 100 : null,
        newOrderingCustomers: suppressAll ? "suppressed_small_group" : newRet.values.newCustomers,
        returningOrderingCustomers: suppressAll ? "suppressed_small_group" : newRet.values.returningCustomers,
        returningCustomerSharePercent:
            suppressAll || newRet.suppressed ? null : pct(returningCustomers, uniqueCustomers),
        frequencySegments: {
            minimumGroupSize: MIN_CUSTOMER_SEGMENT_SIZE,
            oneOrder: suppressAll ? "suppressed_small_group" : freqSegs.values.oneOrder,
            twoToThreeOrders: suppressAll ? "suppressed_small_group" : freqSegs.values.twoToThreeOrders,
            fourOrMoreOrders: suppressAll ? "suppressed_small_group" : freqSegs.values.fourOrMoreOrders,
        },
        privacyPolicy: {
            minimumGroupSize: MIN_CUSTOMER_SEGMENT_SIZE,
            complementarySuppressionApplied: suppressAll || newRet.suppressed || freqSegs.suppressed,
        },
        dataStatus: uniqueCustomers < MIN_CUSTOMER_SEGMENT_SIZE ? "insufficient_data" : "ok",
        limitations: [
            "Strictly aggregated with zero PII (no names, emails, phones, addresses, or individual histories).",
            `Complementary suppression hides entire customer partitions whenever any non-zero segment has fewer than ${MIN_CUSTOMER_SEGMENT_SIZE} customers.`,
            "Derived percentages are set to null whenever underlying customer counts are suppressed.",
            "Residual limitation: repeated overlapping custom-range queries over large datasets cannot guarantee mathematical differential privacy.",
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 8. Customer Retention (explicitly distinguishes returning-customer share from cohort retention)
 */
async function getCustomerRetention(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    if (!isSafeCustomerDisclosureRange(range)) {
        return {
            dateRange: buildRangeMeta(range),
            totalOrderingCustomers: OVERLAPPING_RANGE_MARKER,
            newCustomers: OVERLAPPING_RANGE_MARKER,
            returningCustomers: OVERLAPPING_RANGE_MARKER,
            returningCustomerSharePercent: null,
            cohortRetentionAvailable: false,
            privacyPolicy: {
                minimumGroupSize: MIN_CUSTOMER_SEGMENT_SIZE,
                complementarySuppressionApplied: true,
                restrictedDateRange: true,
                allowedPresets: [...APPROVED_CUSTOMER_CALENDAR_PRESETS],
            },
            definitionNote:
                "Customer retention aggregates are restricted to fixed, completed, non-overlapping calendar periods (previous_week or previous_month).",
            limitations: [
                "Overlapping custom, rolling, or partial date ranges return unavailable instead of zero to reduce differencing risk.",
                "Not a formal differential privacy guarantee.",
            ],
            generatedAt: new Date().toISOString(),
        };
    }

    const [inRangeUsers, priorUsers] = await Promise.all([
        Order.distinct("userId", dateMatch(range)),
        Order.distinct("userId", { createdAt: { $lt: range.start } }),
    ]);

    const priorSet = new Set(priorUsers.map((id) => String(id)));
    let newCustomers = 0;
    let returningCustomers = 0;
    for (const id of inRangeUsers) {
        if (priorSet.has(String(id))) returningCustomers += 1;
        else newCustomers += 1;
    }
    const total = inRangeUsers.length;
    const totalBelowThreshold = total > 0 && total < MIN_CUSTOMER_SEGMENT_SIZE;
    const retPartition = suppressPartition({ newCustomers, returningCustomers });

    return {
        dateRange: buildRangeMeta(range),
        totalOrderingCustomers: totalBelowThreshold ? "suppressed_small_group" : total,
        newCustomers: totalBelowThreshold ? "suppressed_small_group" : retPartition.values.newCustomers,
        returningCustomers: totalBelowThreshold ? "suppressed_small_group" : retPartition.values.returningCustomers,
        returningCustomerSharePercent:
            totalBelowThreshold || retPartition.suppressed ? null : pct(returningCustomers, total),
        cohortRetentionAvailable: false,
        privacyPolicy: {
            minimumGroupSize: MIN_CUSTOMER_SEGMENT_SIZE,
            complementarySuppressionApplied: totalBelowThreshold || retPartition.suppressed,
        },
        definitionNote:
            "Returning customer share measures customers ordering in this window who also ordered before the window start. It is NOT a true cohort retention rate.",
        limitations: [
            total < MIN_CUSTOMER_SEGMENT_SIZE
                ? "Insufficient sample size for reliable retention analysis."
                : "True cohort retention requires longitudinal observation windows to avoid right-censoring bias.",
            `Complementary suppression hides both new and returning counts (and derived share %) when any non-zero count is below ${MIN_CUSTOMER_SEGMENT_SIZE}.`,
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 9. Product Combinations (unordered canonical pairs counted once per basket)
 */
async function getProductCombinations({ limit = 10, minSupportCount = 1, ...dateParams } = {}) {
    const range = resolveAnalyticsDateRange(dateParams);
    const boundedLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);
    const minCount = Math.max(Number(minSupportCount) || 1, 1);

    const orders = await Order.find({ ...dateMatch(range), status: { $ne: "cancelled" } })
        .select("items.productCode items.id items.name")
        .limit(2000)
        .maxTimeMS(AGGREGATION_MAX_TIME_MS)
        .lean();

    const pairCounts = new Map();
    const productCounts = new Map();
    const productNames = new Map();
    let eligibleBaskets = 0;
    let truncatedBaskets = 0;

    for (const order of orders) {
        const uniqueMap = new Map();
        for (const item of order.items || []) {
            const rawCode = item?.productCode || item?.id;
            if (!rawCode) continue;
            const code = String(rawCode).trim().toLowerCase();
            if (!uniqueMap.has(code)) {
                uniqueMap.set(code, item.name || code);
                productNames.set(code, item.name || code);
            }
        }
        let codes = [...uniqueMap.keys()].sort();
        if (codes.length > MAX_BASKET_ITEMS) {
            codes = codes.slice(0, MAX_BASKET_ITEMS);
            truncatedBaskets += 1;
        }
        for (const c of codes) {
            productCounts.set(c, (productCounts.get(c) || 0) + 1);
        }
        if (codes.length < 2) continue;
        eligibleBaskets += 1;

        for (let i = 0; i < codes.length; i++) {
            for (let j = i + 1; j < codes.length; j++) {
                const key = `${codes[i]}||${codes[j]}`;
                pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
            }
        }
    }

    const totalBaskets = orders.length;
    const combinations = [...pairCounts.entries()]
        .filter(([, count]) => count >= minCount)
        .map(([key, count]) => {
            const [a, b] = key.split("||");
            const countA = productCounts.get(a) || 1;
            const countB = productCounts.get(b) || 1;
            const support = totalBaskets > 0 ? Math.round((count / totalBaskets) * 1000) / 1000 : null;
            const confidenceAToB = Math.round((count / countA) * 1000) / 1000;
            const pB = totalBaskets > 0 ? countB / totalBaskets : 0;
            const lift = pB > 0 ? Math.round((confidenceAToB / pB) * 100) / 100 : null;
            return {
                productACode: a,
                productAName: productNames.get(a) || a,
                productBCode: b,
                productBName: productNames.get(b) || b,
                coOccurrenceCount: count,
                support,
                confidenceAToB,
                lift,
            };
        })
        .sort((x, y) => {
            if (y.coOccurrenceCount !== x.coOccurrenceCount) return y.coOccurrenceCount - x.coOccurrenceCount;
            return `${x.productACode}:${x.productBCode}`.localeCompare(`${y.productACode}:${y.productBCode}`);
        })
        .slice(0, boundedLimit);

    return {
        dateRange: buildRangeMeta(range),
        totalBasketsAnalyzed: totalBaskets,
        multiItemBaskets: eligibleBaskets,
        truncatedBaskets,
        combinations,
        limitations: [
            "Pairs are canonicalized unordered (A+B equals B+A) and counted once per basket.",
            "Co-occurrence reflects correlation only and does not prove causation.",
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 10. Period Comparison (equivalent-duration warning + null pct change on zero baseline)
 */
async function compareBusinessPeriods({
    comparisonPreset = "last_7d_vs_prev_7d",
    timezone,
    startDate,
    endDate,
} = {}) {
    let currentParams = { preset: "last_7d", timezone };
    let previousParams = {};

    if (comparisonPreset === "this_week_vs_prev_week") {
        currentParams = { preset: "this_week", timezone };
        previousParams = { preset: "previous_week", timezone };
    } else if (comparisonPreset === "this_month_vs_prev_month") {
        currentParams = { preset: "this_month", timezone };
        previousParams = { preset: "previous_month", timezone };
    } else if (comparisonPreset === "last_30d_vs_prev_30d") {
        currentParams = { preset: "last_30d", timezone };
    } else if (comparisonPreset === "custom" && startDate && endDate) {
        currentParams = { preset: "custom", startDate, endDate, timezone };
    }

    const currentRange = resolveAnalyticsDateRange(currentParams);
    let previousRange;
    if (previousParams.preset) {
        previousRange = resolveAnalyticsDateRange(previousParams);
    } else {
        const prevEndInc = addLocalDays(currentRange.startKey, -1);
        const prevStart = addLocalDays(prevEndInc, -(currentRange.days - 1));
        previousRange = resolveAnalyticsDateRange({
            preset: "custom",
            startDate: prevStart,
            endDate: prevEndInc,
            timezone: currentRange.timezone,
        });
    }

    const [current, previous] = await Promise.all([
        getBusinessOverview({
            preset: "custom",
            startDate: currentRange.startKey,
            endDate: currentRange.endInclusiveKey,
            timezone: currentRange.timezone,
        }),
        getBusinessOverview({
            preset: "custom",
            startDate: previousRange.startKey,
            endDate: previousRange.endInclusiveKey,
            timezone: previousRange.timezone,
        }),
    ]);

    const compareMetric = (curr, prev) => {
        const delta = Math.round((curr - prev) * 100) / 100;
        const pctChange = prev === 0 ? null : Math.round(((curr - prev) / prev) * 1000) / 10;
        return { current: curr, previous: prev, absoluteDifference: delta, percentageChange: pctChange };
    };

    const unequalDuration = currentRange.days !== previousRange.days;

    return {
        comparisonPreset,
        currentPeriod: current.dateRange,
        previousPeriod: previous.dateRange,
        unequalDuration,
        metrics: {
            totalOrders: compareMetric(current.totalOrders, previous.totalOrders),
            completedOrders: compareMetric(current.completedOrders, previous.completedOrders),
            cancelledOrders: compareMetric(current.cancelledOrders, previous.cancelledOrders),
            totalOrderedQuantity: compareMetric(current.totalOrderedQuantity, previous.totalOrderedQuantity),
            demoOrderValue: compareMetric(current.demoOrderValue, previous.demoOrderValue),
            uniqueOrderingCustomers:
                isSafeCustomerDisclosureRange(currentRange) &&
                isSafeCustomerDisclosureRange(previousRange) &&
                typeof current.uniqueOrderingCustomers === "number" &&
                typeof previous.uniqueOrderingCustomers === "number"
                    ? compareMetric(current.uniqueOrderingCustomers, previous.uniqueOrderingCustomers)
                    : {
                          current: isSafeCustomerDisclosureRange(currentRange)
                              ? current.uniqueOrderingCustomers
                              : OVERLAPPING_RANGE_MARKER,
                          previous: isSafeCustomerDisclosureRange(previousRange)
                              ? previous.uniqueOrderingCustomers
                              : OVERLAPPING_RANGE_MARKER,
                          absoluteDifference: null,
                          percentageChange: null,
                      },
        },
        limitations: [
            ...(unequalDuration
                ? [`Partial period (${currentRange.days} day(s)) compared against full prior period (${previousRange.days} day(s)).`]
                : []),
            "When the previous period value is 0, percentageChange is null (undefined) rather than Infinity or 100%.",
            "Demo order value is unpaid test activity, not real revenue.",
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 11. Fulfillment Insights (actual statusHistory durations only; excludes invalid/legacy)
 */
async function getFulfillmentInsights(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    const orders = await Order.find(dateMatch(range))
        .select("status statusHistory createdAt")
        .limit(2000)
        .maxTimeMS(AGGREGATION_MAX_TIME_MS)
        .lean();

    const statusCounts = {
        placed: 0,
        confirmed: 0,
        preparing: 0,
        ready_for_pickup: 0,
        completed: 0,
        cancelled: 0,
        legacy_unknown: 0,
    };

    const confirmMins = [];
    const prepMins = [];
    const readyMins = [];
    const completionMins = [];
    let missingHistoryCount = 0;

    for (const order of orders) {
        const st = order.status;
        if (KNOWN_STATUSES.includes(st)) statusCounts[st] += 1;
        else statusCounts.legacy_unknown += 1;

        const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
        if (history.length === 0) {
            missingHistoryCount += 1;
            continue;
        }

        const tsMap = new Map();
        for (const h of history) {
            if (!h?.status || !h?.changedAt) continue;
            const t = new Date(h.changedAt).getTime();
            if (Number.isFinite(t) && !tsMap.has(h.status)) {
                tsMap.set(h.status, t);
            }
        }

        const pushDiff = (arr, startTs, endTs) => {
            if (!Number.isFinite(startTs) || !Number.isFinite(endTs)) return;
            const diffMin = (endTs - startTs) / 60000;
            if (diffMin >= 0 && diffMin <= 10080) arr.push(diffMin);
        };

        const placedTs = tsMap.get("placed") ?? (order.createdAt ? new Date(order.createdAt).getTime() : NaN);
        pushDiff(confirmMins, placedTs, tsMap.get("confirmed"));
        pushDiff(prepMins, tsMap.get("confirmed") ?? placedTs, tsMap.get("preparing"));
        pushDiff(readyMins, tsMap.get("preparing") ?? placedTs, tsMap.get("ready_for_pickup"));
        pushDiff(completionMins, placedTs, tsMap.get("completed"));
    }

    return {
        dateRange: buildRangeMeta(range),
        totalOrders: orders.length,
        statusCounts,
        missingStatusHistoryOrders: missingHistoryCount,
        durationsMinutes: {
            confirmation: { average: safeAvg(confirmMins), median: median(confirmMins), observations: confirmMins.length },
            preparation: { average: safeAvg(prepMins), median: median(prepMins), observations: prepMins.length },
            readyForPickup: { average: safeAvg(readyMins), median: median(readyMins), observations: readyMins.length },
            completion: { average: safeAvg(completionMins), median: median(completionMins), observations: completionMins.length },
        },
        limitations: [
            "Durations are calculated strictly from recorded statusHistory timestamps; negative or missing durations are excluded.",
            "Legacy orders without statusHistory are counted under legacy_unknown and never fabricated.",
        ],
        generatedAt: new Date().toISOString(),
    };
}

/**
 * 12. Cancellation Insights (no free-text personal cancellation notes exposed)
 */
async function getCancellationInsights(params = {}) {
    const range = resolveAnalyticsDateRange(params);
    const [totals, trendRows, productRows] = await Promise.all([
        Order.aggregate(
            [
                { $match: dateMatch(range) },
                {
                    $group: {
                        _id: null,
                        totalOrders: { $sum: 1 },
                        eligibleOrders: { $sum: { $cond: [{ $in: ["$status", KNOWN_STATUSES] }, 1, 0] } },
                        cancelledOrders: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
                        legacyUnknownOrders: {
                            $sum: { $cond: [{ $not: [{ $in: ["$status", KNOWN_STATUSES] }] }, 1, 0] },
                        },
                    },
                },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        Order.aggregate(
            [
                { $match: { ...dateMatch(range), status: "cancelled" } },
                {
                    $group: {
                        _id: {
                            $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: range.timezone },
                        },
                        cancelledOrders: { $sum: 1 },
                    },
                },
                { $sort: { _id: 1 } },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
        Order.aggregate(
            [
                { $match: { ...dateMatch(range), status: "cancelled" } },
                { $unwind: "$items" },
                {
                    $group: {
                        _id: { $toLower: { $ifNull: ["$items.productCode", "$items.id"] } },
                        name: { $last: "$items.name" },
                        cancelledUnits: { $sum: { $ifNull: ["$items.quantity", 0] } },
                        cancelledOrderIds: { $addToSet: "$_id" },
                    },
                },
                { $sort: { cancelledUnits: -1, _id: 1 } },
                { $limit: 10 },
            ],
            { maxTimeMS: AGGREGATION_MAX_TIME_MS }
        ),
    ]);

    const t = totals[0] || { totalOrders: 0, eligibleOrders: 0, cancelledOrders: 0, legacyUnknownOrders: 0 };

    return {
        dateRange: buildRangeMeta(range),
        totalOrders: t.totalOrders,
        eligibleOrders: t.eligibleOrders,
        cancelledOrders: t.cancelledOrders,
        legacyUnknownOrders: t.legacyUnknownOrders,
        cancellationRatePercent: pct(t.cancelledOrders, t.eligibleOrders),
        trend: trendRows.map((r) => ({ date: r._id, cancelledOrders: r.cancelledOrders })),
        productObservations: productRows.map((p) => ({
            productCode: p._id,
            name: p.name || p._id,
            cancelledUnits: p.cancelledUnits,
            cancelledOrderCount: Array.isArray(p.cancelledOrderIds) ? p.cancelledOrderIds.length : 0,
        })),
        limitations: [
            "Cancellation rate uses eligible orders with recorded status as the denominator (legacy unknown orders excluded).",
            "Free-text cancellation notes are intentionally omitted to protect privacy; observations do not imply causation.",
        ],
        generatedAt: new Date().toISOString(),
    };
}

module.exports = {
    getBusinessOverview,
    getOrderTrends,
    getTopProducts,
    getCategoryPerformance,
    getInventoryInsights,
    getPeakOrderingHours,
    getCustomerInsights,
    getCustomerRetention,
    getProductCombinations,
    compareBusinessPeriods,
    getFulfillmentInsights,
    getCancellationInsights,
    // Expose date helpers for callers/tests
    localMidnightToUtc,
    formatLocalDateKey,
};
