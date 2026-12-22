const mongoose = require("mongoose");
const Order = require("../models/Order");
const { AppError } = require("../middleware/errorHandler");

const CANONICAL_STATUSES = new Set([
    "placed",
    "confirmed",
    "preparing",
    "ready_for_pickup",
    "completed",
    "cancelled",
]);

/**
 * Returns a minimal, customer-safe tracking snapshot from MongoDB.
 * Excludes internal admin IDs, private notes, passwords, and audit details.
 * Legacy orders return trackingAvailable: false without fabricating progress.
 */
function buildCustomerTrackingSnapshot(rawDoc) {
    if (!rawDoc) return null;

    const rawStatus = rawDoc.status || null;
    const rawPaymentStatus = rawDoc.paymentStatus || null;
    const isLegacy = !rawStatus || !rawPaymentStatus || !CANONICAL_STATUSES.has(rawStatus);

    const items = Array.isArray(rawDoc.items)
        ? rawDoc.items.map((i) => ({
              id: i?.productCode || i?.id || "item",
              name: i?.name || "Unknown item",
              quantity: Number(i?.quantity) || 0,
              price:
                  typeof i?.price === "number" && Number.isFinite(i.price)
                      ? i.price
                      : typeof i?.unitPriceInMinorUnits === "number"
                      ? i.unitPriceInMinorUnits / 100
                      : 0,
          }))
        : [];

    const total =
        typeof rawDoc.total === "number" && Number.isFinite(rawDoc.total)
            ? rawDoc.total
            : typeof rawDoc.totalInMinorUnits === "number"
            ? rawDoc.totalInMinorUnits / 100
            : 0;

    if (isLegacy) {
        return {
            orderId: rawDoc._id.toString(),
            orderNumber: rawDoc.orderNumber || `LEGACY-${rawDoc._id.toString().slice(-8).toUpperCase()}`,
            status: "legacy_unknown",
            statusVersion: 0,
            paymentStatus: "legacy_unverified",
            trackingAvailable: false,
            isLegacyOrder: true,
            message: "Live tracking is unavailable for this historical order.",
            items,
            total,
            currency: rawDoc.currency || "INR",
            statusHistory: [],
            createdAt: rawDoc.createdAt ? new Date(rawDoc.createdAt).toISOString() : null,
            updatedAt: rawDoc.updatedAt ? new Date(rawDoc.updatedAt).toISOString() : null,
        };
    }

    const history = Array.isArray(rawDoc.statusHistory)
        ? rawDoc.statusHistory
              .filter((h) => h && typeof h.status === "string")
              .map((h) => ({
                  status: h.status,
                  timestamp: h.changedAt ? new Date(h.changedAt).toISOString() : null,
              }))
        : [];

    return {
        orderId: rawDoc._id.toString(),
        orderNumber: rawDoc.orderNumber || rawDoc._id.toString().slice(-8).toUpperCase(),
        status: rawStatus,
        statusVersion: typeof rawDoc.statusVersion === "number" && rawDoc.statusVersion >= 1 ? rawDoc.statusVersion : 1,
        paymentStatus: rawPaymentStatus,
        trackingAvailable: true,
        isLegacyOrder: false,
        items,
        total,
        currency: rawDoc.currency || "INR",
        statusHistory: history,
        createdAt: rawDoc.createdAt ? new Date(rawDoc.createdAt).toISOString() : null,
        updatedAt: rawDoc.updatedAt ? new Date(rawDoc.updatedAt).toISOString() : null,
    };
}

/**
 * Fetches tracking snapshot strictly scoped to the owning customer (or admin).
 * Returns 404 for both nonexistent and other customers' orders to prevent IDOR enumeration.
 */
async function getOrderTrackingSnapshot({ orderId, user }) {
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
        throw new AppError(404, "Order not found.", "ORDER_NOT_FOUND");
    }

    const objectId = new mongoose.Types.ObjectId(orderId);
    const query =
        user && user.role === "admin"
            ? { _id: objectId }
            : { _id: objectId, userId: new mongoose.Types.ObjectId(user.id) };

    // Use raw collection read so Mongoose schema defaults cannot disguise legacy orders
    const rawDoc = await Order.collection.findOne(query);
    if (!rawDoc) {
        throw new AppError(404, "Order not found.", "ORDER_NOT_FOUND");
    }

    return buildCustomerTrackingSnapshot(rawDoc);
}

module.exports = {
    CANONICAL_STATUSES,
    buildCustomerTrackingSnapshot,
    getOrderTrackingSnapshot,
};
