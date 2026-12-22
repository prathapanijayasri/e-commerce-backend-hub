const mongoose = require("mongoose");
const User = require("../../models/User");
const Order = require("../../models/Order");
const { AppError } = require("../../middleware/errorHandler");

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Privacy-conscious customer directory.
 * Explicitly excludes passwords, tokens, AI chats, voice transcripts, and CustomerPreference.
 */
async function listCustomers({ search, startDate, endDate, sort = "newest", page = 1, limit = 20 } = {}) {
    const filter = { role: { $ne: "admin" } };

    if (search) {
        const safe = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ name: safe }, { email: safe }];
    }
    if (startDate || endDate) {
        filter.createdAt = {};
        if (startDate) filter.createdAt.$gte = new Date(startDate);
        if (endDate) {
            const end = new Date(endDate);
            if (/^\d{4}-\d{2}-\d{2}$/.test(String(endDate))) end.setUTCHours(23, 59, 59, 999);
            filter.createdAt.$lte = end;
        }
    }

    const sortMap = {
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        name_asc: { name: 1 },
    };

    const boundedLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const boundedPage = Math.max(Number(page) || 1, 1);
    const skip = (boundedPage - 1) * boundedLimit;

    const [users, total] = await Promise.all([
        User.find(filter)
            .select("_id name email createdAt")
            .sort(sortMap[sort] || sortMap.newest)
            .skip(skip)
            .limit(boundedLimit)
            .lean(),
        User.countDocuments(filter),
    ]);

    const userIds = users.map((u) => u._id);
    const orderAgg =
        userIds.length > 0
            ? await Order.aggregate([
                  { $match: { userId: { $in: userIds } } },
                  {
                      $group: {
                          _id: "$userId",
                          orderCount: { $sum: 1 },
                          demoOrderCount: {
                              $sum: { $cond: [{ $eq: ["$paymentStatus", "demo_unpaid"] }, 1, 0] },
                          },
                          verifiedPaidOrderCount: {
                              $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] },
                          },
                          verifiedSpendingMinor: {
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
                          lastOrderAt: { $max: "$createdAt" },
                      },
                  },
              ])
            : [];

    const statsById = new Map(orderAgg.map((s) => [s._id.toString(), s]));

    return {
        items: users.map((u) => {
            const s = statsById.get(u._id.toString());
            return {
                id: u._id.toString(),
                name: u.name,
                email: u.email,
                registeredAt: u.createdAt,
                orderCount: s?.orderCount || 0,
                demoOrderCount: s?.demoOrderCount || 0,
                verifiedPaidOrderCount: s?.verifiedPaidOrderCount || 0,
                verifiedSpending: (s?.verifiedSpendingMinor || 0) / 100,
                lastOrderAt: s?.lastOrderAt || null,
            };
        }),
        pagination: {
            page: boundedPage,
            limit: boundedLimit,
            total,
            totalPages: Math.max(Math.ceil(total / boundedLimit), 1),
        },
    };
}

async function getCustomerDetails(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(404, "Customer not found.", "CUSTOMER_NOT_FOUND");
    }
    const user = await User.findOne({ _id: id, role: { $ne: "admin" } })
        .select("_id name email createdAt")
        .lean();
    if (!user) {
        throw new AppError(404, "Customer not found.", "CUSTOMER_NOT_FOUND");
    }

    const orders = await Order.find({ userId: user._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .select("orderNumber total paymentStatus status inventoryPool items createdAt")
        .lean();

    const demoOrderCount = orders.filter((o) => o.paymentStatus === "demo_unpaid").length;
    const verifiedPaidOrderCount = orders.filter((o) => o.paymentStatus === "paid").length;
    const verifiedSpending = orders
        .filter((o) => o.paymentStatus === "paid" && o.status !== "cancelled")
        .reduce((sum, o) => sum + (o.total || 0), 0);

    return {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        registeredAt: user.createdAt,
        orderCount: orders.length,
        demoOrderCount,
        verifiedPaidOrderCount,
        verifiedSpending,
        lastOrderAt: orders[0]?.createdAt || null,
        recentOrders: orders.map((o) => ({
            _id: o._id.toString(),
            orderNumber: o.orderNumber || o._id.toString().slice(-8).toUpperCase(),
            total: o.total,
            paymentStatus: o.paymentStatus,
            status: o.status,
            itemCount: Array.isArray(o.items) ? o.items.reduce((sum, i) => sum + (i.quantity || 0), 0) : 0,
            createdAt: o.createdAt,
        })),
    };
}

module.exports = {
    listCustomers,
    getCustomerDetails,
};
