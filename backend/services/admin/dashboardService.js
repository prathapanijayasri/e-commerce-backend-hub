const Order = require("../../models/Order");
const Product = require("../../models/Product");
const User = require("../../models/User");

const BUSINESS_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Resolves inclusive/exclusive UTC boundaries for business date filters in IST.
 */
function resolveDateRange({ range = "30d", startDate, endDate } = {}) {
    const nowUtc = Date.now();
    const nowIst = new Date(nowUtc + IST_OFFSET_MS);
    const startOfTodayIst = Date.UTC(
        nowIst.getUTCFullYear(),
        nowIst.getUTCMonth(),
        nowIst.getUTCDate()
    ) - IST_OFFSET_MS;

    if (range === "custom" && (startDate || endDate)) {
        const start = startDate ? new Date(startDate) : new Date(startOfTodayIst - 29 * 86400000);
        const end = endDate ? new Date(endDate) : new Date(nowUtc);
        if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(endDate))) {
            end.setUTCHours(23, 59, 59, 999);
        }
        return { range: "custom", start, end, timezone: BUSINESS_TIMEZONE };
    }

    if (range === "today") {
        return {
            range: "today",
            start: new Date(startOfTodayIst),
            end: new Date(startOfTodayIst + 86400000 - 1),
            timezone: BUSINESS_TIMEZONE,
        };
    }

    if (range === "7d") {
        return {
            range: "7d",
            start: new Date(startOfTodayIst - 6 * 86400000),
            end: new Date(nowUtc),
            timezone: BUSINESS_TIMEZONE,
        };
    }

    return {
        range: "30d",
        start: new Date(startOfTodayIst - 29 * 86400000),
        end: new Date(nowUtc),
        timezone: BUSINESS_TIMEZONE,
    };
}

async function getDashboardOverview({ range = "30d", startDate, endDate } = {}) {
    const window = resolveDateRange({ range, startDate, endDate });
    const orderMatch = { createdAt: { $gte: window.start, $lte: window.end } };
    const canonicalProductMatch = {
        productCode: { $exists: true, $type: "string", $ne: "" },
    };

    const [
        orderFacetResult,
        recentOrders,
        productStats,
        totalCustomers,
    ] = await Promise.all([
        // Single $facet pass over the indexed createdAt window (replaces 3 separate Order scans)
        Order.aggregate([
            { $match: orderMatch },
            {
                $facet: {
                    metrics: [
                        {
                            $group: {
                                _id: null,
                                totalOrders: { $sum: 1 },
                                demoOrders: {
                                    $sum: { $cond: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, 1, 0] },
                                },
                                testModeOrders: {
                                    $sum: {
                                        $cond: [
                                            { $in: ["$paymentStatus", ["test_paid", "test_refund_pending", "test_partially_refunded", "test_refunded"]] },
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
                                                    { $in: ["$paymentStatus", ["test_paid", "test_refund_pending", "test_partially_refunded", "test_refunded"]] },
                                                    { $ne: ["$status", "cancelled"] },
                                                ],
                                            },
                                            { $ifNull: ["$totalInMinorUnits", { $multiply: ["$total", 100] }] },
                                            0,
                                        ],
                                    },
                                },
                                legacyOrders: {
                                    $sum: {
                                        $cond: [
                                            { $not: [{ $in: ["$paymentStatus", ["demo_unpaid", "paid", "test_paid", "test_refund_pending", "test_partially_refunded", "test_refunded", "pending", "failed"]] }] },
                                            1,
                                            0,
                                        ],
                                    },
                                },
                                verifiedPaidOrders: {
                                    $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] },
                                },
                                verifiedRevenueMinor: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $and: [
                                                    { $eq: ["$paymentStatus", "paid"] },
                                                    { $ne: ["$status", "cancelled"] },
                                                ],
                                            },
                                            { $ifNull: ["$totalInMinorUnits", { $multiply: ["$total", 100] }] },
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
                                            { $ifNull: ["$totalInMinorUnits", { $multiply: ["$total", 100] }] },
                                            0,
                                        ],
                                    },
                                },
                                legacyOrderValueMinor: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $not: [{ $in: ["$paymentStatus", ["demo_unpaid", "paid", "pending", "failed"]] }],
                                            },
                                            { $ifNull: ["$totalInMinorUnits", { $multiply: ["$total", 100] }] },
                                            0,
                                        ],
                                    },
                                },
                            },
                        },
                    ],
                    statusBreakdown: [
                        { $group: { _id: { $ifNull: ["$status", "legacy_unknown"] }, count: { $sum: 1 } } },
                    ],
                    topProducts: [
                        { $match: { status: { $ne: "cancelled" } } },
                        { $unwind: "$items" },
                        {
                            $group: {
                                _id: { $ifNull: ["$items.productCode", "$items.id"] },
                                name: { $first: "$items.name" },
                                quantity: { $sum: "$items.quantity" },
                                demoValueMinor: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ["$paymentStatus", "demo_unpaid"] },
                                            { $ifNull: ["$items.lineTotalInMinorUnits", { $multiply: ["$items.price", "$items.quantity", 100] }] },
                                            0,
                                        ],
                                    },
                                },
                                verifiedRevenueMinor: {
                                    $sum: {
                                        $cond: [
                                            { $eq: ["$paymentStatus", "paid"] },
                                            { $ifNull: ["$items.lineTotalInMinorUnits", { $multiply: ["$items.price", "$items.quantity", 100] }] },
                                            0,
                                        ],
                                    },
                                },
                            },
                        },
                        { $sort: { quantity: -1 } },
                        { $limit: 5 },
                    ],
                },
            },
        ]),
        Order.find(orderMatch)
            .sort({ createdAt: -1 })
            .limit(8)
            .populate("userId", "name email")
            .select("orderNumber userId total totalInMinorUnits paymentStatus status inventoryPool items createdAt")
            .lean(),
        Product.aggregate([
            { $match: canonicalProductMatch },
            {
                $group: {
                    _id: null,
                    activeCanonicalProducts: {
                        $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] },
                    },
                    archivedProducts: {
                        $sum: { $cond: [{ $eq: ["$status", "archived"] }, 1, 0] },
                    },
                    lowStockProducts: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$status", "active"] },
                                        { $gt: ["$demoStock", 0] },
                                        { $lte: ["$demoStock", "$lowStockThreshold"] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    outOfStockProducts: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $eq: ["$status", "active"] },
                                        { $eq: ["$demoStock", 0] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                },
            },
        ]),
        User.countDocuments({ role: { $ne: "admin" } }),
    ]);

    const orderFacet = orderFacetResult[0] || {};
    const orderMetrics = orderFacet.metrics || [];
    const statusBreakdown = orderFacet.statusBreakdown || [];
    const topProducts = orderFacet.topProducts || [];

    const om = orderMetrics[0] || {
        totalOrders: 0,
        demoOrders: 0,
        legacyOrders: 0,
        verifiedPaidOrders: 0,
        verifiedRevenueMinor: 0,
        demoOrderValueMinor: 0,
        legacyOrderValueMinor: 0,
    };
    const ps = productStats[0] || {
        activeCanonicalProducts: 0,
        archivedProducts: 0,
        lowStockProducts: 0,
        outOfStockProducts: 0,
    };

    return {
        dateRange: {
            range: window.range,
            start: window.start.toISOString(),
            end: window.end.toISOString(),
            timezone: window.timezone,
        },
        metrics: {
            totalOrders: om.totalOrders,
            demoOrders: om.demoOrders,
            testModeOrders: om.testModeOrders || 0,
            simulatedTestPaymentValue: (om.simulatedTestPaymentValueMinor || 0) / 100,
            legacyOrders: om.legacyOrders || 0,
            verifiedPaidOrders: om.verifiedPaidOrders,
            // Demo and unverified legacy orders are strictly excluded from verified revenue
            verifiedRevenue: om.verifiedRevenueMinor / 100,
            verifiedRevenueMinor: om.verifiedRevenueMinor,
            demoOrderValue: om.demoOrderValueMinor / 100,
            demoOrderValueMinor: om.demoOrderValueMinor,
            legacyOrderValue: (om.legacyOrderValueMinor || 0) / 100,
            totalCustomers,
            activeCanonicalProducts: ps.activeCanonicalProducts,
            archivedProducts: ps.archivedProducts,
            lowStockProducts: ps.lowStockProducts,
            outOfStockProducts: ps.outOfStockProducts,
        },
        ordersByStatus: statusBreakdown.map((s) => ({ status: s._id, count: s.count })),
        recentOrders: recentOrders.map((o) => ({
            _id: o._id.toString(),
            orderNumber: o.orderNumber || `LEGACY-${o._id.toString().slice(-8).toUpperCase()}`,
            customer: o.userId
                ? { id: o.userId._id?.toString(), name: o.userId.name, email: o.userId.email }
                : null,
            itemCount: Array.isArray(o.items) ? o.items.reduce((sum, i) => sum + (i.quantity || 0), 0) : 0,
            total: o.total,
            paymentStatus: o.paymentStatus || "legacy_unverified",
            status: o.status || "legacy_unknown",
            inventoryPool: o.inventoryPool || "unknown",
            createdAt: o.createdAt,
        })),
        mostOrderedProducts: topProducts.map((p) => ({
            productCode: p._id,
            name: p.name,
            quantity: p.quantity,
            verifiedRevenue: p.verifiedRevenueMinor / 100,
            demoOrderValue: p.demoValueMinor / 100,
        })),
    };
}

module.exports = {
    BUSINESS_TIMEZONE,
    resolveDateRange,
    getDashboardOverview,
};
