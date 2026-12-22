const Order = require("../../models/Order");
const Product = require("../../models/Product");
const User = require("../../models/User");
const { resolveDateRange, BUSINESS_TIMEZONE } = require("./dashboardService");

async function getAnalytics({ range = "30d", startDate, endDate } = {}) {
    const window = resolveDateRange({ range, startDate, endDate });
    const orderMatch = { createdAt: { $gte: window.start, $lte: window.end } };

    const [
        orderFacetResult,
        registrationTrend,
        inventoryOverview,
    ] = await Promise.all([
        // Single $facet pass over the indexed createdAt window (replaces 4 separate Order scans)
        Order.aggregate([
            { $match: orderMatch },
            {
                $facet: {
                    dailyTrends: [
                        {
                            $group: {
                                _id: {
                                    $dateToString: {
                                        format: "%Y-%m-%d",
                                        date: "$createdAt",
                                        timezone: BUSINESS_TIMEZONE,
                                    },
                                },
                                totalOrders: { $sum: 1 },
                                demoOrders: {
                                    $sum: { $cond: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, 1, 0] },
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
                            },
                        },
                        { $sort: { _id: 1 } },
                    ],
                    ordersByStatus: [
                        { $group: { _id: "$status", count: { $sum: 1 } } },
                    ],
                    categoryPerf: [
                        { $match: { status: { $ne: "cancelled" } } },
                        { $unwind: "$items" },
                        {
                            $lookup: {
                                from: "products",
                                localField: "items.productCode",
                                foreignField: "productCode",
                                as: "product",
                            },
                        },
                        {
                            $group: {
                                _id: { $ifNull: [{ $arrayElemAt: ["$product.category", 0] }, "Other"] },
                                unitsSold: { $sum: "$items.quantity" },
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
                        { $sort: { unitsSold: -1 } },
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
                        { $limit: 10 },
                    ],
                },
            },
        ]),
        User.aggregate([
            {
                $match: {
                    role: { $ne: "admin" },
                    createdAt: { $gte: window.start, $lte: window.end },
                },
            },
            {
                $group: {
                    _id: {
                        $dateToString: {
                            format: "%Y-%m-%d",
                            date: "$createdAt",
                            timezone: BUSINESS_TIMEZONE,
                        },
                    },
                    registrations: { $sum: 1 },
                },
            },
            { $sort: { _id: 1 } },
        ]),
        Product.aggregate([
            {
                $match: {
                    productCode: { $exists: true, $type: "string", $ne: "" },
                    status: "active",
                },
            },
            {
                $group: {
                    _id: null,
                    inStock: { $sum: { $cond: [{ $gt: ["$demoStock", "$lowStockThreshold"] }, 1, 0] } },
                    lowStock: {
                        $sum: {
                            $cond: [
                                { $and: [{ $gt: ["$demoStock", 0] }, { $lte: ["$demoStock", "$lowStockThreshold"] }] },
                                1,
                                0,
                            ],
                        },
                    },
                    outOfStock: { $sum: { $cond: [{ $eq: ["$demoStock", 0] }, 1, 0] } },
                },
            },
        ]),
    ]);

    const orderFacet = orderFacetResult[0] || {};
    const dailyTrends = orderFacet.dailyTrends || [];
    const ordersByStatus = orderFacet.ordersByStatus || [];
    const categoryPerf = orderFacet.categoryPerf || [];
    const topProducts = orderFacet.topProducts || [];

    const verifiedPaidOrders = dailyTrends.reduce((s, d) => s + d.verifiedPaidOrders, 0);
    const verifiedRevenueMinor = dailyTrends.reduce((s, d) => s + d.verifiedRevenueMinor, 0);
    const avgVerifiedOrderValue =
        verifiedPaidOrders > 0 ? Math.round(verifiedRevenueMinor / verifiedPaidOrders) / 100 : 0;

    const inv = inventoryOverview[0] || { inStock: 0, lowStock: 0, outOfStock: 0 };

    return {
        dateRange: {
            range: window.range,
            start: window.start.toISOString(),
            end: window.end.toISOString(),
            timezone: window.timezone,
        },
        summary: {
            verifiedPaidOrders,
            verifiedRevenue: verifiedRevenueMinor / 100,
            averageVerifiedOrderValue: avgVerifiedOrderValue,
            demoOrders: dailyTrends.reduce((s, d) => s + d.demoOrders, 0),
            demoOrderValue: dailyTrends.reduce((s, d) => s + d.demoOrderValueMinor, 0) / 100,
        },
        dailyTrends: dailyTrends.map((d) => ({
            date: d._id,
            totalOrders: d.totalOrders,
            demoOrders: d.demoOrders,
            verifiedPaidOrders: d.verifiedPaidOrders,
            verifiedRevenue: d.verifiedRevenueMinor / 100,
            demoOrderValue: d.demoOrderValueMinor / 100,
        })),
        ordersByStatus: ordersByStatus.map((s) => ({ status: s._id, count: s.count })),
        categoryPerformance: categoryPerf.map((c) => ({
            category: c._id,
            unitsSold: c.unitsSold,
            verifiedRevenue: c.verifiedRevenueMinor / 100,
            demoOrderValue: c.demoValueMinor / 100,
        })),
        mostOrderedProducts: topProducts.map((p) => ({
            productCode: p._id,
            name: p.name,
            quantity: p.quantity,
            verifiedRevenue: p.verifiedRevenueMinor / 100,
            demoOrderValue: p.demoValueMinor / 100,
        })),
        registrationTrend: registrationTrend.map((r) => ({
            date: r._id,
            registrations: r.registrations,
        })),
        inventoryOverview: inv,
    };
}

module.exports = {
    getAnalytics,
};
