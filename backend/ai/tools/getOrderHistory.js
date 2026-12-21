const Order = require("../../models/Order");

async function getOrderHistory(args, context) {
    const page = Math.max(args.page || 1, 1);
    const limit = Math.min(Math.max(args.limit || 5, 1), 20);
    const skip = (page - 1) * limit;

    // Strictly scoped to verified JWT userId; returns minimal fields (no email/PII)
    const [orders, total] = await Promise.all([
        Order.find({ userId: context.user.id })
            .select("orderNumber items total totalInMinorUnits currency status paymentStatus createdAt")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Order.countDocuments({ userId: context.user.id }),
    ]);

    return {
        ok: true,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.max(Math.ceil(total / limit), 1),
        },
        orders: orders.map((order) => ({
            id: order._id.toString(),
            orderNumber: order.orderNumber || null,
            status: order.status || "placed",
            paymentStatus: order.paymentStatus || "unverified",
            total: order.total,
            totalInMinorUnits: order.totalInMinorUnits ?? Math.round((order.total || 0) * 100),
            currency: order.currency || "INR",
            createdAt: order.createdAt,
            items: (order.items || []).map((item) => ({
                name: item.name,
                quantity: item.quantity,
                price: item.price,
            })),
        })),
        actions: [{ type: "VIEW_ORDERS" }],
    };
}

module.exports = getOrderHistory;
