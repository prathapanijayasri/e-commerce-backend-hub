const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const request = require("supertest");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const TEST_JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.NODE_ENV = "test";
process.env.RAZORPAY_ENABLED = "false";
process.env.RAZORPAY_MODE = "test";

const { createApp } = require("../app");
const User = require("../models/User");
const Product = require("../models/Product");
const Cart = require("../models/Cart");
const Order = require("../models/Order");
const Payment = require("../models/Payment");
const PaymentEvent = require("../models/PaymentEvent");
const InventoryReservation = require("../models/InventoryReservation");
const InventoryMovement = require("../models/InventoryMovement");
const {
    RazorpayTestClient,
    computePaymentSignature,
    computeWebhookSignature,
    safeCompareHexSignature,
} = require("../services/payments/razorpayClient");
const {
    releaseReservationTransactional,
} = require("../services/payments/inventoryReservationService");
const { reconcileExpiredReservations } = require("../services/payments/paymentReconciliationService");
const { getBusinessOverview } = require("../services/analytics/businessAnalyticsService");
const { getDashboardOverview } = require("../services/admin/dashboardService");
const { TOOL_REGISTRY } = require("../ai/toolRegistry");
const { ANALYST_TOOLS } = require("../ai/businessAnalyst/analystToolRegistry");

function signToken(user, roleOverride = null) {
    return jwt.sign(
        { id: user._id.toString(), email: user.email, role: roleOverride || user.role },
        TEST_JWT_SECRET,
        { expiresIn: "1h" }
    );
}

function createSpyMockClient(keySecret, webhookSecret) {
    let seq = 1;
    let rfndSeq = 1;
    const orders = new Map();
    const payments = new Map();
    const spy = {
        createOrderCalls: 0,
        createRefundCalls: 0,
        refundDelayMs: 0,
        getProviderName: () => "razorpay",
        getPublicKeyId: () => "rzp_test_SpyKey12345",
        async createOrder({ amountInMinorUnits, currency, receipt, notes }) {
            spy.createOrderCalls += 1;
            const id = `order_p81_${String(seq++).padStart(4, "0")}`;
            const order = { id, amount: amountInMinorUnits, currency, receipt, status: "created", notes };
            orders.set(id, order);
            return order;
        },
        async fetchOrder(id) {
            return orders.get(id) || null;
        },
        async fetchOrderPayments(orderId) {
            return { items: [...payments.values()].filter((p) => p.order_id === orderId) };
        },
        async listOrdersByReceipt(receipt) {
            return { items: [...orders.values()].filter((o) => o.receipt === receipt) };
        },
        async fetchPayment(id) {
            return payments.get(id) || null;
        },
        async createRefund({ providerPaymentId, amountInMinorUnits, notes }) {
            spy.createRefundCalls += 1;
            if (spy.refundDelayMs > 0) {
                await new Promise((r) => setTimeout(r, spy.refundDelayMs));
            }
            return {
                id: `rfnd_p81_${String(rfndSeq++).padStart(4, "0")}`,
                payment_id: providerPaymentId,
                amount: amountInMinorUnits,
                currency: "INR",
                status: "processed",
                notes,
            };
        },
        verifyPaymentSignature({ orderId, paymentId, signature }) {
            return safeCompareHexSignature(computePaymentSignature({ orderId, paymentId, keySecret }), signature);
        },
        verifyWebhookSignature({ rawBody, signature }) {
            return safeCompareHexSignature(computeWebhookSignature({ rawBody, webhookSecret }), signature);
        },
        seedPayment(obj) {
            payments.set(obj.id, obj);
        },
        signPayment(orderId, paymentId) {
            return computePaymentSignature({ orderId, paymentId, keySecret });
        },
        signWebhook(rawBody) {
            return computeWebhookSignature({ rawBody, webhookSecret });
        },
    };
    return spy;
}

describe("Phase 8.1 — Security, Concurrency, Analytics & Tool Isolation", () => {
    let replSet;
    let mockClient;
    let app;
    let alice;
    let bob;
    let admin;
    let tokenAlice;
    let tokenBob;
    let tokenAdmin;
    let espresso;
    let keySecret;
    let webhookSecret;

    before(async () => {
        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        await mongoose.connect(replSet.getUri());
        keySecret = crypto.randomBytes(16).toString("hex");
        webhookSecret = crypto.randomBytes(16).toString("hex");
        mockClient = createSpyMockClient(keySecret, webhookSecret);
        app = createApp({
            paymentClient: mockClient,
            paymentConfigOverride: {
                enabled: true,
                mode: "test",
                keyId: "rzp_test_SpyKey12345",
                keySecret,
                webhookSecret,
                reservationTtlMinutes: 15,
                currency: "INR",
            },
        });
    });

    after(async () => {
        await mongoose.disconnect();
        await replSet.stop();
    });

    beforeEach(async () => {
        await Promise.all([
            User.deleteMany({}),
            Product.deleteMany({}),
            Cart.deleteMany({}),
            Order.deleteMany({}),
            Payment.deleteMany({}),
            PaymentEvent.deleteMany({}),
            InventoryReservation.deleteMany({}),
            InventoryMovement.deleteMany({}),
        ]);
        mockClient.createOrderCalls = 0;
        mockClient.createRefundCalls = 0;
        mockClient.refundDelayMs = 0;

        [alice, bob, admin] = await User.create([
            { name: "Alice", email: "alice81@test.local", password: "hashed-password", role: "customer" },
            { name: "Bob", email: "bob81@test.local", password: "hashed-password", role: "customer" },
            { name: "Admin", email: "admin81@test.local", password: "hashed-password", role: "admin" },
        ]);
        tokenAlice = signToken(alice);
        tokenBob = signToken(bob);
        tokenAdmin = signToken(admin);

        espresso = await Product.create({
            productCode: "espresso",
            name: "Espresso",
            description: "Rich espresso",
            category: "Classic",
            image: "/images/espresso.jpg",
            priceInMinorUnits: 25000,
            price: 250,
            stock: 50,
            demoStock: 5,
            isActive: true,
            isArchived: false,
        });
    });

    it("prevents RazorpayTestClient initialization on live mode, rzp_live_*, or placeholder secrets", async () => {
        const badConfigs = [
            { enabled: true, mode: "live", keyId: "rzp_test_Abc123", keySecret: "validsecretvalue1234", webhookSecret: "" },
            { enabled: true, mode: "test", keyId: "rzp_live_Abc123", keySecret: "validsecretvalue1234", webhookSecret: "" },
            { enabled: true, mode: "test", keyId: "rzp_test_Abc123", keySecret: "placeholder_secret", webhookSecret: "" },
            { enabled: false, mode: "test", keyId: "", keySecret: "", webhookSecret: "" },
        ];
        for (const cfg of badConfigs) {
            const client = new RazorpayTestClient(cfg);
            await assert.rejects(() => client.createOrder({ amountInMinorUnits: 25000, receipt: "r1" }));
            assert.throws(() => client.getPublicKeyId());
        }
    });

    it("prevents concurrent partial refunds from exceeding captured amount and enforces refund idempotency conflict", async () => {
        const created = await request(app)
            .post("/api/payments/create-order")
            .set("Authorization", `Bearer ${tokenAlice}`)
            .set("Idempotency-Key", "p81-rfnd-1")
            .send({ items: [{ id: "espresso", quantity: 2 }], expectedTotalInMinorUnits: 50000 });
        const { paymentId } = created.body.payment;
        const { providerOrderId } = created.body.checkout;
        const providerPaymentId = "pay_p81_rfnd_01";
        mockClient.seedPayment({
            id: providerPaymentId,
            order_id: providerOrderId,
            amount: 50000,
            currency: "INR",
            status: "captured",
        });
        await request(app)
            .post("/api/payments/verify")
            .set("Authorization", `Bearer ${tokenAlice}`)
            .send({
                paymentId,
                razorpay_order_id: providerOrderId,
                razorpay_payment_id: providerPaymentId,
                razorpay_signature: mockClient.signPayment(providerOrderId, providerPaymentId),
            });

        mockClient.refundDelayMs = 40;
        const [r1, r2] = await Promise.all([
            request(app)
                .post(`/api/admin/payments/${paymentId}/refund`)
                .set("Authorization", `Bearer ${tokenAdmin}`)
                .send({ amountInMinorUnits: 30000, refundKey: "rfnd-race-1", confirmTestRefund: true }),
            request(app)
                .post(`/api/admin/payments/${paymentId}/refund`)
                .set("Authorization", `Bearer ${tokenAdmin}`)
                .send({ amountInMinorUnits: 30000, refundKey: "rfnd-race-2", confirmTestRefund: true }),
        ]);

        const statuses = [r1.status, r2.status].sort();
        assert.deepEqual(statuses, [201, 409]);
        assert.equal(mockClient.createRefundCalls, 1);

        const updatedPayment = await Payment.findById(paymentId).lean();
        assert.equal(updatedPayment.refundedAmountInMinorUnits, 30000);
        assert.equal(updatedPayment.status, "partially_refunded");

        // Reusing refundKey with a DIFFERENT amount must return 409 IDEMPOTENCY_CONFLICT
        const winningKey = r1.status === 201 ? "rfnd-race-1" : "rfnd-race-2";
        const conflict = await request(app)
            .post(`/api/admin/payments/${paymentId}/refund`)
            .set("Authorization", `Bearer ${tokenAdmin}`)
            .send({ amountInMinorUnits: 10000, refundKey: winningKey, confirmTestRefund: true });
        assert.equal(conflict.status, 409);
        assert.equal(conflict.body.code, "IDEMPOTENCY_CONFLICT");

        // Demoted admin (JWT says admin, DB says customer) must be rejected with 403
        const forgedAdminToken = signToken(alice, "admin");
        const denied = await request(app)
            .post(`/api/admin/payments/${paymentId}/refund`)
            .set("Authorization", `Bearer ${forgedAdminToken}`)
            .send({ amountInMinorUnits: 10000, refundKey: "rfnd-demoted", confirmTestRefund: true });
        assert.equal(denied.status, 403);
    });

    it("restores demoStock exactly once under concurrent release and prevents demo + test overselling", async () => {
        await Product.updateOne({ _id: espresso._id }, { $set: { demoStock: 1 } });

        // Race ordinary demo checkout vs Razorpay Test Mode reservation for the last 1 unit
        const [demoRes, testRes] = await Promise.all([
            request(app)
                .post("/api/orders")
                .set("Authorization", `Bearer ${tokenBob}`)
                .set("Idempotency-Key", "race-demo-1")
                .send({ items: [{ id: "espresso", quantity: 1 }], expectedTotalInMinorUnits: 25000 }),
            request(app)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenAlice}`)
                .set("Idempotency-Key", "race-test-1")
                .send({ items: [{ id: "espresso", quantity: 1 }], expectedTotalInMinorUnits: 25000 }),
        ]);

        assert.deepEqual([demoRes.status, testRes.status].sort(), [201, 409]);
        const afterRace = await Product.findById(espresso._id).lean();
        assert.equal(afterRace.demoStock, 0);
        assert.equal(afterRace.stock, 50);

        if (testRes.status === 201) {
            const reservation = await InventoryReservation.findOne({ paymentId: testRes.body.payment.paymentId }).lean();
            const relRun = async () => {
                const s = await mongoose.startSession();
                try {
                    await s.withTransaction(async () => {
                        await releaseReservationTransactional({ reservationId: reservation._id, targetStatus: "released", session: s });
                    });
                } finally {
                    await s.endSession();
                }
            };
            await Promise.all([relRun(), relRun()]);
            const restored = await Product.findById(espresso._id).lean();
            assert.equal(restored.demoStock, 1);
            const releaseMoves = await InventoryMovement.countDocuments({ reason: "payment_reservation_release" });
            assert.equal(releaseMoves, 1);
        }
    });

    it("rejects webhook whitespace tampering and malformed JSON with valid signatures", async () => {
        const body = JSON.stringify({ event: "payment.captured", payload: {} });
        const sig = mockClient.signWebhook(body);

        const tamperedWs = await request(app)
            .post("/api/payments/webhook/razorpay")
            .set("Content-Type", "application/json")
            .set("x-razorpay-signature", sig)
            .send(`${body} `);
        assert.equal(tamperedWs.status, 400);
        assert.equal(tamperedWs.body.code, "INVALID_WEBHOOK_SIGNATURE");

        const badJson = "{not-valid-json";
        const malformed = await request(app)
            .post("/api/payments/webhook/razorpay")
            .set("Content-Type", "application/json")
            .set("x-razorpay-signature", mockClient.signWebhook(badJson))
            .send(badJson);
        assert.equal(malformed.status, 400);
        assert.equal(malformed.body.code, "INVALID_WEBHOOK_PAYLOAD");
    });

    it("keeps Phase 9 financial analytics strictly separated and preserves AI tool counts (11 barista / 12 analyst)", async () => {
        const baristaTools = Object.values(TOOL_REGISTRY);
        const analystTools = Object.values(ANALYST_TOOLS);
        assert.equal(baristaTools.length, 11);
        assert.equal(analystTools.length, 12);
        for (const t of [...baristaTools, ...analystTools]) {
            assert.doesNotMatch(t.name, /payment|refund|razorpay|live/i);
        }

        // Seed 1 demo_unpaid order (₹250) + 1 raw legacy order without paymentStatus (₹100) + 1 test_paid order (₹500)
        await Order.collection.insertOne({
            userId: bob._id,
            items: [{ id: "espresso", name: "Espresso", quantity: 1, price: 100 }],
            total: 100,
            createdAt: new Date(),
            updatedAt: new Date(),
        });
        await Order.create([
            {
                orderNumber: "SS-DEMO-1",
                userId: alice._id,
                idempotencyKey: "p81-demo-1",
                items: [{ id: "espresso", productCode: "espresso", name: "Espresso", quantity: 1, price: 250, unitPriceInMinorUnits: 25000, lineTotalInMinorUnits: 25000 }],
                total: 250,
                totalInMinorUnits: 25000,
                paymentStatus: "demo_unpaid",
                inventoryPool: "demo",
                status: "placed",
                statusVersion: 1,
            },
            {
                orderNumber: "SS-TEST-1",
                userId: alice._id,
                idempotencyKey: "p81-test-1",
                items: [{ id: "espresso", productCode: "espresso", name: "Espresso", quantity: 2, price: 250, unitPriceInMinorUnits: 25000, lineTotalInMinorUnits: 50000 }],
                total: 500,
                totalInMinorUnits: 50000,
                paymentStatus: "test_paid",
                paymentMode: "test",
                inventoryPool: "demo",
                status: "placed",
                statusVersion: 1,
            },
        ]);

        const overview = await getBusinessOverview({ preset: "last_30d" });
        assert.equal(overview.verifiedPaidRevenue, 0);
        assert.equal(overview.demoOrders, 1);
        assert.equal(overview.demoOrderValue, 250);
        assert.equal(overview.testModeOrders, 1);
        assert.equal(overview.simulatedTestPaymentValue, 500);

        const dash = await getDashboardOverview();
        assert.equal(dash.metrics.verifiedRevenue, 0);
        assert.equal(dash.metrics.demoOrders, 1);
        assert.equal(dash.metrics.demoOrderValue, 250);
        assert.equal(dash.metrics.testModeOrders, 1);
        assert.equal(dash.metrics.simulatedTestPaymentValue, 500);
    });

    it("supports idempotent repeated expiry reconciliation without double-restoring demoStock", async () => {
        const created = await request(app)
            .post("/api/payments/create-order")
            .set("Authorization", `Bearer ${tokenAlice}`)
            .set("Idempotency-Key", "p81-exp-1")
            .send({ items: [{ id: "espresso", quantity: 2 }], expectedTotalInMinorUnits: 50000 });
        assert.equal(created.status, 201);
        assert.equal((await Product.findById(espresso._id).lean()).demoStock, 3);

        await InventoryReservation.updateOne(
            { paymentId: created.body.payment.paymentId },
            { $set: { expiresAt: new Date(Date.now() - 60_000) } }
        );
        const [s1, s2] = await Promise.all([
            reconcileExpiredReservations({ client: mockClient }),
            reconcileExpiredReservations({ client: mockClient }),
        ]);
        assert.ok(s1.checked >= 1 || s2.checked >= 1);
        assert.equal((await Product.findById(espresso._id).lean()).demoStock, 5);
        assert.equal(await InventoryMovement.countDocuments({ reason: "payment_reservation_expired" }), 1);
    });
});
