const mongoose = require("mongoose");
const Order = require("../../models/Order");
const { AppError } = require("../../middleware/errorHandler");
const { adjustProductStock } = require("../inventoryService");
const { recordAuditLog } = require("./auditService");
const { emitOrderStatusUpdated } = require("../../realtime/orderEvents");

/**
 * Explicit fulfillment state machine compatible with existing order records.
 * Completed and cancelled orders are terminal (no arbitrary rollbacks).
 */
const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
    placed: ["confirmed", "preparing", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["ready_for_pickup", "completed", "cancelled"],
    ready_for_pickup: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
});

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeAdminOrder(doc) {
    if (!doc) return null;
    const customer =
        doc.userId && typeof doc.userId === "object" && doc.userId.name
            ? {
                  id: doc.userId._id?.toString(),
                  name: doc.userId.name,
                  email: doc.userId.email,
              }
            : null;

    const rawPaymentStatus = doc.paymentStatus || null;
    const rawStatus = doc.status || null;
    const isLegacyOrder = !rawPaymentStatus || !rawStatus;
    const paymentStatus = rawPaymentStatus || "legacy_unverified";
    const status = rawStatus || "legacy_unknown";
    const orderType =
        rawPaymentStatus === "paid"
            ? "paid"
            : ["test_paid", "test_refund_pending", "test_partially_refunded", "test_refunded"].includes(rawPaymentStatus)
            ? "test_mode"
            : rawPaymentStatus === "demo_unpaid"
            ? "demo"
            : "legacy";

    const safeItems = Array.isArray(doc.items)
        ? doc.items.map((item) => {
              const qty = Number(item?.quantity) || 0;
              const unitPrice =
                  typeof item?.price === "number" && Number.isFinite(item.price)
                      ? item.price
                      : typeof item?.unitPriceInMinorUnits === "number"
                      ? item.unitPriceInMinorUnits / 100
                      : 0;
              const lineTotal =
                  typeof item?.lineTotal === "number" && Number.isFinite(item.lineTotal)
                      ? item.lineTotal
                      : typeof item?.lineTotalInMinorUnits === "number"
                      ? item.lineTotalInMinorUnits / 100
                      : unitPrice * qty;

              return {
                  id: item?.productCode || item?.id || "unknown",
                  productCode: item?.productCode || null,
                  name: item?.name || "Unknown item",
                  quantity: qty,
                  price: unitPrice,
                  lineTotal,
              };
          })
        : [];

    const total =
        typeof doc.total === "number" && Number.isFinite(doc.total)
            ? doc.total
            : typeof doc.totalInMinorUnits === "number"
            ? doc.totalInMinorUnits / 100
            : 0;

    return {
        _id: doc._id.toString(),
        orderNumber: doc.orderNumber || `LEGACY-${doc._id.toString().slice(-8).toUpperCase()}`,
        isLegacyOrder,
        orderType,
        customer,
        items: safeItems,
        itemCount: safeItems.reduce((sum, i) => sum + i.quantity, 0),
        total,
        totalInMinorUnits:
            typeof doc.totalInMinorUnits === "number"
                ? doc.totalInMinorUnits
                : Math.round(total * 100),
        currency: doc.currency || "INR",
        paymentStatus,
        inventoryPool: doc.inventoryPool || "unknown",
        status,
        statusVersion: typeof doc.statusVersion === "number" && doc.statusVersion >= 1 ? doc.statusVersion : 1,
        allowedNextStatuses: rawStatus ? ALLOWED_STATUS_TRANSITIONS[rawStatus] || [] : [],
        restockedAt: doc.restockedAt || null,
        statusHistory: Array.isArray(doc.statusHistory) ? doc.statusHistory : [],
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
    };
}

async function listAdminOrders({
    search,
    status,
    paymentStatus,
    orderType,
    startDate,
    endDate,
    sort = "newest",
    page = 1,
    limit = 20,
} = {}) {
    const filter = {};
    if (status && status !== "all") {
        if (status === "legacy_unknown") {
            filter.$or = [{ status: { $exists: false } }, { status: null }];
        } else {
            filter.status = status;
        }
    }
    if (paymentStatus && paymentStatus !== "all") {
        if (paymentStatus === "legacy_unverified") {
            filter.paymentStatus = { $in: [null, undefined] };
        } else {
            filter.paymentStatus = paymentStatus;
        }
    }
    if (orderType === "demo") filter.paymentStatus = "demo_unpaid";
    if (orderType === "paid") filter.paymentStatus = "paid";
    if (orderType === "legacy") {
        filter.$and = [
            ...(filter.$and || []),
            {
                $or: [
                    { paymentStatus: { $exists: false } },
                    { paymentStatus: null },
                ],
            },
        ];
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

    if (search) {
        const safe = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ orderNumber: safe }, { "items.name": safe }];
    }

    const sortMap = {
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        total_desc: { total: -1, createdAt: -1 },
        total_asc: { total: 1, createdAt: -1 },
    };

    const boundedLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const boundedPage = Math.max(Number(page) || 1, 1);
    const skip = (boundedPage - 1) * boundedLimit;

    const [docs, total] = await Promise.all([
        Order.find(filter)
            .sort(sortMap[sort] || sortMap.newest)
            .skip(skip)
            .limit(boundedLimit)
            .populate("userId", "name email")
            .lean(),
        Order.countDocuments(filter),
    ]);

    return {
        items: docs.map(serializeAdminOrder),
        pagination: {
            page: boundedPage,
            limit: boundedLimit,
            total,
            totalPages: Math.max(Math.ceil(total / boundedLimit), 1),
        },
    };
}

async function getAdminOrderById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(404, "Order not found.", "ORDER_NOT_FOUND");
    }
    const doc = await Order.findById(id).populate("userId", "name email").lean();
    if (!doc) {
        throw new AppError(404, "Order not found.", "ORDER_NOT_FOUND");
    }
    return serializeAdminOrder(doc);
}

/**
 * Transitions order fulfillment status inside a MongoDB transaction.
 * Cancellation atomically restores previously deducted stock (demo or merchant)
 * EXACTLY ONCE using restockedAt guard and records InventoryMovement + AdminAuditLog.
 */
async function updateOrderStatus({ orderId, nextStatus, note = "", actorId, requestId = "", expectedStatusVersion }) {
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
        throw new AppError(404, "Order not found.", "ORDER_NOT_FOUND");
    }

    const session = await mongoose.startSession();
    let eventPayload = null;
    try {
        let updatedDoc = null;
        await session.withTransaction(async () => {
            const order = await Order.findById(orderId).session(session);
            if (!order) {
                throw new AppError(404, "Order not found.", "ORDER_NOT_FOUND");
            }

            const rawOrder = await Order.collection.findOne({ _id: order._id }, { session });
            if (!rawOrder?.status || !rawOrder?.paymentStatus) {
                throw new AppError(
                    409,
                    "Legacy orders without recorded fulfillment/payment status cannot be transitioned or restocked automatically.",
                    "LEGACY_ORDER_PROTECTED"
                );
            }

            const currentVersion = typeof order.statusVersion === "number" && order.statusVersion >= 1 ? order.statusVersion : 1;
            if (typeof expectedStatusVersion === "number" && expectedStatusVersion !== currentVersion) {
                throw new AppError(
                    409,
                    "Order was updated by another administrator. Please refresh and try again.",
                    "STATUS_CONFLICT"
                );
            }

            const allowed = ALLOWED_STATUS_TRANSITIONS[order.status] || [];
            if (!allowed.includes(nextStatus)) {
                throw new AppError(
                    409,
                    `Cannot transition order from "${order.status}" to "${nextStatus}".`,
                    "INVALID_STATUS_TRANSITION"
                );
            }

            const previousStatus = order.status;
            const nextVersion = currentVersion + 1;
            const changedAt = new Date();

            order.status = nextStatus;
            order.statusVersion = nextVersion;
            order.statusHistory.push({
                status: nextStatus,
                changedAt,
                note: String(note || "").slice(0, 300),
                actorId,
            });

            let restockedItems = [];
            if (nextStatus === "cancelled" && !order.restockedAt) {
                const pool = order.inventoryPool === "merchant" ? "merchant" : "demo";
                for (const item of order.items || []) {
                    const code = item.productCode || item.id;
                    if (!code || !item.quantity) continue;
                    try {
                        const mov = await adjustProductStock({
                            identifier: code,
                            delta: item.quantity,
                            inventoryPool: pool,
                            reason: "order_rollback",
                            actorId,
                            orderId: order._id,
                            session,
                        });
                        restockedItems.push(mov);
                    } catch (err) {
                        // Skip missing legacy product codes without breaking historical cancellation
                        if (err.code !== "PRODUCT_NOT_FOUND") throw err;
                    }
                }
                order.restockedAt = new Date();
            }

            await order.save({ session });
            updatedDoc = order;

            await recordAuditLog({
                administratorId: actorId,
                action: nextStatus === "cancelled" ? "order.cancelled" : "order.status_updated",
                entityType: "order",
                entityId: order._id.toString(),
                before: { status: previousStatus, statusVersion: currentVersion },
                after: {
                    status: nextStatus,
                    statusVersion: nextVersion,
                    ...(restockedItems.length > 0 ? { restockedCount: restockedItems.length } : {}),
                },
                reason: note,
                requestId,
                session,
            });

            eventPayload = {
                orderId: order._id.toString(),
                orderNumber: order.orderNumber || order._id.toString().slice(-8).toUpperCase(),
                previousStatus,
                status: nextStatus,
                statusVersion: nextVersion,
                occurredAt: changedAt.toISOString(),
            };
        });

        // Emit ONLY AFTER transaction successfully committed!
        if (eventPayload) {
            emitOrderStatusUpdated(eventPayload);
        }

        const populated = await Order.findById(updatedDoc._id).populate("userId", "name email").lean();
        return serializeAdminOrder(populated);
    } finally {
        await session.endSession();
    }
}

module.exports = {
    ALLOWED_STATUS_TRANSITIONS,
    serializeAdminOrder,
    listAdminOrders,
    getAdminOrderById,
    updateOrderStatus,
};
