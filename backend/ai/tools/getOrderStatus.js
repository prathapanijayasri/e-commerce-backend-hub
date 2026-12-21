const mongoose = require("mongoose");
const Order = require("../../models/Order");

async function getOrderStatus(args, context) {
    const identifier = args.orderIdentifier.trim();

    const query = { userId: context.user.id };
    if (mongoose.Types.ObjectId.isValid(identifier)) {
        query.$or = [{ _id: identifier }, { orderNumber: identifier }];
    } else {
        query.orderNumber = identifier;
    }

    const order = await Order.findOne(query)
        .select("orderNumber status paymentStatus total currency createdAt updatedAt")
        .lean();

    if (!order) {
        return {
            ok: false,
            error: `No order found matching "${identifier}" for your account.`,
        };
    }

    return {
        ok: true,
        order: {
            id: order._id.toString(),
            orderNumber: order.orderNumber || null,
            status: order.status || "placed",
            paymentStatus: order.paymentStatus || "unverified",
            total: order.total,
            currency: order.currency || "INR",
            createdAt: order.createdAt,
            updatedAt: order.updatedAt,
        },
        note: "Preparation and delivery time estimates are not tracked by this system.",
        actions: [{ type: "VIEW_ORDERS" }],
    };
}

module.exports = getOrderStatus;
