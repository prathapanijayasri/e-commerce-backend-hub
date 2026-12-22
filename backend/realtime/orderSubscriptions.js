const mongoose = require("mongoose");
const { getOrderTrackingSnapshot } = require("../services/orderTrackingService");
const { getOrderRoomName } = require("./orderEvents");

/**
 * Registers private, DB-authorized order subscription handlers on a socket.
 * Clients can NEVER join arbitrary rooms — only server-derived `order:<id>`
 * rooms after MongoDB ownership verification.
 */
function registerOrderSubscriptions(socket, { maxSubsPerMinute = 30 } = {}) {
    const subTimestamps = [];

    function checkRateLimit() {
        const now = Date.now();
        while (subTimestamps.length > 0 && now - subTimestamps[0] > 60_000) {
            subTimestamps.shift();
        }
        if (subTimestamps.length >= maxSubsPerMinute) {
            return false;
        }
        subTimestamps.push(now);
        return true;
    }

    socket.on("order:subscribe", async (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => {};

        if (!socket.data?.user?.id) {
            return reply({ ok: false, code: "AUTH_REQUIRED", message: "Authentication required." });
        }

        if (!checkRateLimit()) {
            return reply({ ok: false, code: "RATE_LIMIT", message: "Too many subscription requests." });
        }

        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
            return reply({ ok: false, code: "INVALID_PAYLOAD", message: "Invalid subscription payload." });
        }

        // Ignore any client-supplied room/userId/role fields
        const orderId = typeof payload.orderId === "string" ? payload.orderId.trim() : "";
        if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
            return reply({ ok: false, code: "INVALID_ORDER_ID", message: "Invalid order identifier." });
        }

        try {
            const snapshot = await getOrderTrackingSnapshot({
                orderId,
                user: socket.data.user,
            });

            const room = getOrderRoomName(snapshot.orderId);
            await socket.join(room);

            socket.emit("order:tracking_snapshot", snapshot);
            return reply({ ok: true, snapshot });
        } catch (err) {
            const code = err?.code || "ORDER_NOT_FOUND";
            return reply({
                ok: false,
                code,
                message: code === "ORDER_NOT_FOUND" ? "Order not found." : "Unable to subscribe to order.",
            });
        }
    });

    socket.on("order:unsubscribe", async (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => {};
        const orderId =
            payload && typeof payload === "object" && typeof payload.orderId === "string"
                ? payload.orderId.trim()
                : "";

        if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
            await socket.leave(getOrderRoomName(orderId));
        }
        return reply({ ok: true });
    });
}

module.exports = {
    registerOrderSubscriptions,
};
