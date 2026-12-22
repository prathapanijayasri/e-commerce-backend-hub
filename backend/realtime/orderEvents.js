const crypto = require("crypto");

let activeIo = null;

function getOrderRoomName(orderId) {
    return `order:${String(orderId)}`;
}

function setRealtimeEmitter(io) {
    activeIo = io || null;
}

function getRealtimeEmitter() {
    return activeIo;
}

/**
 * Publishes a minimal, customer-safe status update event to the private
 * server-generated room for that order AFTER the DB transaction commits.
 * Never throws so notification errors cannot roll back committed orders.
 */
function emitOrderStatusUpdated({
    orderId,
    orderNumber,
    previousStatus,
    status,
    statusVersion,
    occurredAt = new Date().toISOString(),
}) {
    if (!activeIo) {
        return { emitted: false, reason: "realtime_disabled" };
    }

    const payload = {
        eventId: `evt-${crypto.randomBytes(6).toString("hex")}`,
        eventType: "order:status_updated",
        orderId: String(orderId),
        orderNumber: String(orderNumber || ""),
        previousStatus: previousStatus || null,
        status,
        statusVersion: Number(statusVersion) || 1,
        occurredAt: typeof occurredAt === "string" ? occurredAt : new Date(occurredAt).toISOString(),
    };

    try {
        activeIo.to(getOrderRoomName(orderId)).emit("order:status_updated", payload);
        return { emitted: true, eventId: payload.eventId };
    } catch (err) {
        console.warn("[REALTIME] Failed to emit order:status_updated:", err.message);
        return { emitted: false, reason: "emit_failed" };
    }
}

module.exports = {
    getOrderRoomName,
    setRealtimeEmitter,
    getRealtimeEmitter,
    emitOrderStatusUpdated,
};
