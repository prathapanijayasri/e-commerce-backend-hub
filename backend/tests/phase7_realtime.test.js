const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { io: ioClient } = require("../../node_modules/socket.io-client");

const { connectDB, disconnectDB } = require("../config/db");
const { createApp } = require("../app");
const { initRealtimeServer } = require("../realtime/socketServer");
const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const { runProductMigration } = require("../scripts/migrateProducts");

const TEST_JWT_SECRET = "phase7-realtime-test-jwt-secret-min-32-chars!";

function connectClient(port, options = {}) {
    return ioClient(`http://127.0.0.1:${port}`, {
        transports: ["websocket"],
        reconnection: false,
        ...options,
    });
}

function waitForEvent(socket, eventName, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${eventName}`)), timeoutMs);
        socket.once(eventName, (data) => {
            clearTimeout(timer);
            resolve(data);
        });
    });
}

function waitForConnectError(socket, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Timeout waiting for connect_error")), timeoutMs);
        socket.once("connect_error", (err) => {
            clearTimeout(timer);
            resolve(err);
        });
    });
}

describe("Phase 7: Real-Time Order Tracking Security & Integration", () => {
    let replSet;
    let httpServer;
    let realtime;
    let port;
    let app;
    const activeClients = [];

    before(async () => {
        process.env.NODE_ENV = "test";
        process.env.JWT_SECRET = TEST_JWT_SECRET;
        process.env.GEMINI_API_KEY = "mock-key";
        process.env.REALTIME_ENABLED = "true";

        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        await connectDB(replSet.getUri());

        app = createApp({
            logLevel: "silent",
            rateLimit: { windowMs: 60000, globalMax: 1000, authWindowMs: 60000, authMax: 200, chatWindowMs: 60000, chatMax: 200 },
        });
        httpServer = http.createServer(app);
        realtime = initRealtimeServer(httpServer, {
            enabled: true,
            corsOrigins: ["http://localhost:8081", /127\.0\.0\.1/],
            revalidateIntervalMs: 60000,
        });

        await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
        port = httpServer.address().port;
    });

    after(async () => {
        for (const c of activeClients) {
            try { c.close(); } catch { /* ignore */ }
        }
        if (realtime) await realtime.close();
        await new Promise((resolve) => httpServer.close(resolve));
        await disconnectDB();
        await replSet.stop();
    });

    beforeEach(async () => {
        await Promise.all([User.deleteMany({}), Product.deleteMany({}), Order.deleteMany({})]);
        await runProductMigration({ dryRun: false, initialDemoStock: 20, initialMerchantStock: 5 });
    });

    async function createUser(email, role = "customer") {
        await request(app).post("/api/auth/register").send({
            name: email.split("@")[0],
            email,
            password: "Password123!",
        });
        if (role === "admin") {
            await User.updateOne({ email: email.toLowerCase() }, { $set: { role: "admin" } });
        }
        const login = await request(app).post("/api/auth/login").send({ email, password: "Password123!" });
        return { user: login.body.user, token: login.body.token };
    }

    it("rejects missing, invalid, expired, and query-string JWT socket handshakes", async () => {
        const missing = connectClient(port);
        activeClients.push(missing);
        const errMissing = await waitForConnectError(missing);
        assert.equal(errMissing.message, "AUTH_REQUIRED");

        const invalid = connectClient(port, { auth: { token: "not-a-jwt" } });
        activeClients.push(invalid);
        const errInvalid = await waitForConnectError(invalid);
        assert.equal(errInvalid.message, "INVALID_TOKEN");

        const expiredToken = jwt.sign({ id: "000000000000000000000001" }, TEST_JWT_SECRET, { expiresIn: "-1s" });
        const expired = connectClient(port, { auth: { token: expiredToken } });
        activeClients.push(expired);
        const errExpired = await waitForConnectError(expired);
        assert.equal(errExpired.message, "TOKEN_EXPIRED");

        const queryTok = connectClient(port, { query: { token: "should-be-rejected" } });
        activeClients.push(queryTok);
        const errQuery = await waitForConnectError(queryTok);
        assert.equal(errQuery.message, "QUERY_TOKEN_FORBIDDEN");
    });

    it("delivers real-time status_updated events only to the owning customer and increments statusVersion", async () => {
        const admin = await createUser("admin@example.com", "admin");
        const alice = await createUser("alice@example.com", "customer");
        const bob = await createUser("bob@example.com", "customer");

        const orderRes = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${alice.token}`)
            .set("Idempotency-Key", "rt-order-1")
            .send({ items: [{ id: "espresso", quantity: 1 }] });
        assert.equal(orderRes.status, 201);
        const orderId = orderRes.body.order._id;

        const aliceSock = connectClient(port, { auth: { token: alice.token } });
        const bobSock = connectClient(port, { auth: { token: bob.token } });
        activeClients.push(aliceSock, bobSock);

        await Promise.all([waitForEvent(aliceSock, "connect"), waitForEvent(bobSock, "connect")]);

        // Alice can subscribe to her own order
        const aliceAck = await new Promise((resolve) => aliceSock.emit("order:subscribe", { orderId }, resolve));
        assert.equal(aliceAck.ok, true);
        assert.equal(aliceAck.snapshot.status, "placed");
        assert.equal(aliceAck.snapshot.statusVersion, 1);

        // Bob CANNOT subscribe to Alice's order
        const bobAck = await new Promise((resolve) => bobSock.emit("order:subscribe", { orderId }, resolve));
        assert.equal(bobAck.ok, false);
        assert.equal(bobAck.code, "ORDER_NOT_FOUND");

        // Bob receives NO private event when admin updates Alice's order
        let bobReceivedEvent = false;
        bobSock.on("order:status_updated", () => { bobReceivedEvent = true; });

        const eventPromise = waitForEvent(aliceSock, "order:status_updated");
        const patchRes = await request(app)
            .patch(`/api/admin/orders/${orderId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "confirmed", expectedStatusVersion: 1 });
        assert.equal(patchRes.status, 200);

        const event = await eventPromise;
        assert.equal(event.orderId, orderId);
        assert.equal(event.previousStatus, "placed");
        assert.equal(event.status, "confirmed");
        assert.equal(event.statusVersion, 2);
        assert.equal(bobReceivedEvent, false);

        // Stale expectedStatusVersion conflict returns 409 STATUS_CONFLICT
        const conflictRes = await request(app)
            .patch(`/api/admin/orders/${orderId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "preparing", expectedStatusVersion: 1 });
        assert.equal(conflictRes.status, 409);
        assert.equal(conflictRes.body.code, "STATUS_CONFLICT");

        // Invalid REST IDOR attempt by Bob returns 404
        const idorRes = await request(app)
            .get(`/api/orders/${orderId}/tracking`)
            .set("Authorization", `Bearer ${bob.token}`);
        assert.equal(idorRes.status, 404);

        // Alice REST tracking returns authoritative state with private, no-store header
        const restRes = await request(app)
            .get(`/api/orders/${orderId}/tracking`)
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(restRes.status, 200);
        assert.equal(restRes.body.status, "confirmed");
        assert.equal(restRes.body.statusVersion, 2);
        assert.match(restRes.headers["cache-control"] || "", /private,\s*no-store/i);

        aliceSock.close();
        bobSock.close();
    });

    it("returns trackingAvailable: false for legacy orders without fabricating status progress", async () => {
        const alice = await createUser("legacy-alice@example.com", "customer");
        const inserted = await Order.collection.insertOne({
            userId: alice.user.id ? new (require("mongoose").Types.ObjectId)(alice.user.id) : null,
            items: [{ id: "drip", name: "Drip Coffee", quantity: 1, price: 200 }],
            total: 200,
            createdAt: new Date(),
            updatedAt: new Date(),
        });

        const res = await request(app)
            .get(`/api/orders/${inserted.insertedId}/tracking`)
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.trackingAvailable, false);
        assert.equal(res.body.isLegacyOrder, true);
        assert.equal(res.body.status, "legacy_unknown");
        assert.match(res.body.message, /unavailable/i);
    });

    it("rejects malformed subscription payloads and emits no event on invalid transitions", async () => {
        const admin = await createUser("admin@example.com", "admin");
        const alice = await createUser("alice@example.com", "customer");

        const orderRes = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${alice.token}`)
            .set("Idempotency-Key", "rt-order-2")
            .send({ items: [{ id: "espresso", quantity: 1 }] });
        const orderId = orderRes.body.order._id;

        const sock = connectClient(port, { auth: { token: alice.token } });
        activeClients.push(sock);
        await waitForEvent(sock, "connect");

        const badPayload = await new Promise((resolve) => sock.emit("order:subscribe", "not-an-object", resolve));
        assert.equal(badPayload.ok, false);
        assert.equal(badPayload.code, "INVALID_PAYLOAD");

        const badId = await new Promise((resolve) => sock.emit("order:subscribe", { orderId: "invalid-id" }, resolve));
        assert.equal(badId.ok, false);
        assert.equal(badId.code, "INVALID_ORDER_ID");

        // Subscribe cleanly, then verify invalid status jump emits NO event
        const okAck = await new Promise((resolve) => sock.emit("order:subscribe", { orderId }, resolve));
        assert.equal(okAck.ok, true);

        let emitted = false;
        sock.on("order:status_updated", () => { emitted = true; });

        const badTransition = await request(app)
            .patch(`/api/admin/orders/${orderId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "completed" });
        assert.equal(badTransition.status, 409);

        await new Promise((r) => setTimeout(r, 80));
        assert.equal(emitted, false);

        sock.close();
    });

    it("prevents double restocking under concurrent admin cancellations and preserves committed state on emitter failure", async () => {
        const admin = await createUser("admin@example.com", "admin");
        const alice = await createUser("alice@example.com", "customer");

        const orderRes = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${alice.token}`)
            .set("Idempotency-Key", "rt-concurrent-cancel-1")
            .send({ items: [{ id: "espresso", quantity: 3 }] });
        const orderId = orderRes.body.order._id;
        const stockAfterOrder = (await Product.findOne({ productCode: "espresso" }).lean()).demoStock;
        assert.equal(stockAfterOrder, 17);

        const [c1, c2] = await Promise.all([
            request(app)
                .patch(`/api/admin/orders/${orderId}/status`)
                .set("Authorization", `Bearer ${admin.token}`)
                .send({ status: "cancelled", expectedStatusVersion: 1 }),
            request(app)
                .patch(`/api/admin/orders/${orderId}/status`)
                .set("Authorization", `Bearer ${admin.token}`)
                .send({ status: "cancelled", expectedStatusVersion: 1 }),
        ]);

        const statuses = [c1.status, c2.status].sort((a, b) => a - b);
        assert.deepEqual(statuses, [200, 409]);
        const stockAfterCancel = (await Product.findOne({ productCode: "espresso" }).lean()).demoStock;
        assert.equal(stockAfterCancel, 20); // Restocked EXACTLY ONCE

        // Verify post-commit emitter failure never rolls back a committed DB transition
        const { setRealtimeEmitter, getRealtimeEmitter } = require("../realtime/orderEvents");
        const prevIo = getRealtimeEmitter();
        try {
            const order2 = await request(app)
                .post("/api/orders")
                .set("Authorization", `Bearer ${alice.token}`)
                .set("Idempotency-Key", "rt-emit-fail-1")
                .send({ items: [{ id: "latte", quantity: 1 }] });
            const o2Id = order2.body.order._id;

            setRealtimeEmitter({ to: () => { throw new Error("Simulated socket outage"); } });
            const patchRes = await request(app)
                .patch(`/api/admin/orders/${o2Id}/status`)
                .set("Authorization", `Bearer ${admin.token}`)
                .send({ status: "confirmed" });
            assert.equal(patchRes.status, 200);
            assert.equal(patchRes.body.status, "confirmed");
            const dbOrder = await Order.findById(o2Id).lean();
            assert.equal(dbOrder.status, "confirmed");
            assert.equal(dbOrder.statusVersion, 2);
        } finally {
            setRealtimeEmitter(prevIo);
        }
    });

    it("enforces per-socket order:subscribe rate limiting", async () => {
        const alice = await createUser("rl-alice@example.com", "customer");
        const orderRes = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${alice.token}`)
            .set("Idempotency-Key", "rt-rl-order-1")
            .send({ items: [{ id: "espresso", quantity: 1 }] });
        const orderId = orderRes.body.order._id;

        const sock = connectClient(port, { auth: { token: alice.token } });
        activeClients.push(sock);
        await waitForEvent(sock, "connect");

        let hitRateLimit = false;
        for (let i = 0; i < 35; i += 1) {
            const ack = await new Promise((resolve) => sock.emit("order:subscribe", { orderId }, resolve));
            if (ack.code === "RATE_LIMIT") {
                hitRateLimit = true;
                break;
            }
        }
        assert.equal(hitRateLimit, true);
        sock.close();
    });
});
