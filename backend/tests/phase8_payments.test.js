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
    validatePaymentConfig,
    getPublicPaymentStatus,
} = require("../config/paymentConfig");
const {
    computePaymentSignature,
    computeWebhookSignature,
    safeCompareHexSignature,
} = require("../services/payments/razorpayClient");
const { reconcileExpiredReservations } = require("../services/payments/paymentReconciliationService");
const { getBusinessOverview } = require("../services/analytics/businessAnalyticsService");
const { getDashboardOverview } = require("../services/admin/dashboardService");

function signToken(user) {
    return jwt.sign({ id: user._id.toString(), email: user.email, role: user.role }, TEST_JWT_SECRET, {
        expiresIn: "1h",
    });
}

function createMockRazorpayClient({ keyId = "rzp_test_MockKey12345", keySecret, webhookSecret } = {}) {
    const _keySecret = keySecret || crypto.randomBytes(16).toString("hex");
    const _webhookSecret = webhookSecret || crypto.randomBytes(16).toString("hex");
    let orderSeq = 1;
    let refundSeq = 1;
    const orders = new Map();
    const payments = new Map();

    const client = {
        _keySecret,
        _webhookSecret,
        nextCreateOrderBehavior: null,
        createOrderCalls: 0,
        createRefundCalls: 0,
        getProviderName: () => "razorpay",
        getPublicKeyId: () => keyId,
        async createOrder({ amountInMinorUnits, currency, receipt, notes }) {
            client.createOrderCalls += 1;
            if (typeof client.nextCreateOrderBehavior === "function") {
                const fn = client.nextCreateOrderBehavior;
                client.nextCreateOrderBehavior = null;
                return fn({ amountInMinorUnits, currency, receipt, notes });
            }
            const id = `order_test_${String(orderSeq++).padStart(4, "0")}`;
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
        async fetchPayment(paymentId) {
            return payments.get(paymentId) || null;
        },
        async createRefund({ providerPaymentId, amountInMinorUnits, notes }) {
            client.createRefundCalls += 1;
            return {
                id: `rfnd_test_${String(refundSeq++).padStart(4, "0")}`,
                payment_id: providerPaymentId,
                amount: amountInMinorUnits,
                currency: "INR",
                status: "processed",
                notes,
            };
        },
        verifyPaymentSignature({ orderId, paymentId, signature }) {
            const expected = computePaymentSignature({ orderId, paymentId, keySecret: _keySecret });
            return safeCompareHexSignature(expected, signature);
        },
        verifyWebhookSignature({ rawBody, signature }) {
            const expected = computeWebhookSignature({ rawBody, webhookSecret: _webhookSecret });
            return safeCompareHexSignature(expected, signature);
        },
        seedPayment(paymentObj) {
            payments.set(paymentObj.id, paymentObj);
            return paymentObj;
        },
        signPayment(orderId, paymentId) {
            return computePaymentSignature({ orderId, paymentId, keySecret: _keySecret });
        },
        signWebhook(rawBody) {
            return computeWebhookSignature({ rawBody, webhookSecret: _webhookSecret });
        },
    };

    return client;
}

describe("Phase 8 — Razorpay Test Mode Payment Integration", () => {
    let replSet;
    let mockClient;
    let appEnabled;
    let appDisabled;
    let customerA;
    let customerB;
    let adminUser;
    let tokenA;
    let tokenB;
    let tokenAdmin;
    let espresso;
    let cappuccino;
    let testSecret;
    let testWebhookSecret;

    before(async () => {
        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        await mongoose.connect(replSet.getUri());

        testSecret = crypto.randomBytes(16).toString("hex");
        testWebhookSecret = crypto.randomBytes(16).toString("hex");
        mockClient = createMockRazorpayClient({ keySecret: testSecret, webhookSecret: testWebhookSecret });

        const enabledConfig = {
            enabled: true,
            mode: "test",
            keyId: "rzp_test_MockKey12345",
            keySecret: testSecret,
            webhookSecret: testWebhookSecret,
            reservationTtlMinutes: 15,
            currency: "INR",
        };
        const disabledConfig = {
            enabled: false,
            mode: "test",
            keyId: "",
            keySecret: "",
            webhookSecret: "",
            reservationTtlMinutes: 15,
            currency: "INR",
        };

        appEnabled = createApp({ paymentClient: mockClient, paymentConfigOverride: enabledConfig });
        appDisabled = createApp({ paymentClient: mockClient, paymentConfigOverride: disabledConfig });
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
        mockClient.nextCreateOrderBehavior = null;

        [customerA, customerB, adminUser] = await User.create([
            { name: "Alice Test", email: "alice@test.local", password: "hashed-password", role: "customer" },
            { name: "Bob Test", email: "bob@test.local", password: "hashed-password", role: "customer" },
            { name: "Admin Test", email: "admin@test.local", password: "hashed-password", role: "admin" },
        ]);
        tokenA = signToken(customerA);
        tokenB = signToken(customerB);
        tokenAdmin = signToken(adminUser);

        [espresso, cappuccino] = await Product.create([
            {
                productCode: "espresso",
                name: "Espresso",
                description: "Bold single shot",
                category: "Classic",
                image: "/images/espresso.jpg",
                priceInMinorUnits: 25000,
                price: 250,
                stock: 100,
                demoStock: 10,
                isActive: true,
                isArchived: false,
            },
            {
                productCode: "cappuccino",
                name: "Cappuccino",
                description: "Velvety milk foam",
                category: "Espresso",
                image: "/images/cappuccino.jpg",
                priceInMinorUnits: 35000,
                price: 350,
                stock: 100,
                demoStock: 2,
                isActive: true,
                isArchived: false,
            },
        ]);
    });

    describe("Configuration Safety", () => {
        it("disables payments by default and rejects live mode / rzp_live_* / placeholder secrets", () => {
            const def = getPublicPaymentStatus({ enabled: false, mode: "test", keyId: "", keySecret: "", webhookSecret: "", reservationTtlMinutes: 15 });
            assert.equal(def.enabled, false);
            assert.equal(def.mode, "disabled");

            const liveMode = validatePaymentConfig({ enabled: true, mode: "live", keyId: "rzp_test_Valid123", keySecret: "validsecretvalue123", webhookSecret: "", reservationTtlMinutes: 15 });
            assert.equal(liveMode.valid, false);
            assert.equal(liveMode.enabled, false);

            const liveKey = validatePaymentConfig({ enabled: true, mode: "test", keyId: "rzp_live_Forbidden123", keySecret: "validsecretvalue123", webhookSecret: "", reservationTtlMinutes: 15 });
            assert.equal(liveKey.valid, false);
            assert.equal(liveKey.enabled, false);

            const placeholder = validatePaymentConfig({ enabled: true, mode: "test", keyId: "rzp_test_Valid123", keySecret: "replace_with_real_secret", webhookSecret: "", reservationTtlMinutes: 15 });
            assert.equal(placeholder.valid, false);
            assert.equal(placeholder.enabled, false);
        });

        it("preserves demo_unpaid checkout when Razorpay Test Mode is disabled", async () => {
            const cfgRes = await request(appDisabled).get("/api/payments/config");
            assert.equal(cfgRes.status, 200);
            assert.equal(cfgRes.body.enabled, false);

            const payAttempt = await request(appDisabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "disabled-key-01")
                .send({ items: [{ id: "espresso", quantity: 1 }] });
            assert.equal(payAttempt.status, 503);

            const demoOrder = await request(appDisabled)
                .post("/api/orders")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "demo-order-01")
                .send({ items: [{ id: "espresso", quantity: 1 }], expectedTotalInMinorUnits: 25000 });
            assert.equal(demoOrder.status, 201);
            assert.equal(demoOrder.body.order.paymentStatus, "demo_unpaid");
        });
    });

    describe("Server-Authoritative Order Creation & Reservations", () => {
        it("rejects unauthenticated requests and enforces server-side pricing + PRICE_CHANGED", async () => {
            const unauth = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Idempotency-Key", "unauth-01")
                .send({ items: [{ id: "espresso", quantity: 1 }] });
            assert.equal(unauth.status, 401);

            const tampered = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "price-tamper-01")
                .send({ items: [{ id: "espresso", quantity: 2 }], expectedTotalInMinorUnits: 100 });
            assert.equal(tampered.status, 409);
            assert.equal(tampered.body.code, "PRICE_CHANGED");
            assert.equal(tampered.body.currentTotalInMinorUnits, 50000);
            assert.equal(mockClient.createOrderCalls, 0);
        });

        it("supports idempotent replay, rejects payload conflicts, and isolates demoStock from merchant stock", async () => {
            const first = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "idem-001")
                .send({ items: [{ id: "espresso", quantity: 2 }], expectedTotalInMinorUnits: 50000 });
            assert.equal(first.status, 201);
            assert.equal(first.body.payment.amountInMinorUnits, 50000);
            assert.equal(first.body.payment.mode, "test");
            assert.equal(first.body.checkout.keyId, "rzp_test_MockKey12345");
            assert.equal(mockClient.createOrderCalls, 1);

            const replay = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "idem-001")
                .send({ items: [{ id: "espresso", quantity: 2 }], expectedTotalInMinorUnits: 50000 });
            assert.equal(replay.status, 200);
            assert.equal(replay.body.idempotentReplay, true);
            assert.equal(replay.body.payment.paymentId, first.body.payment.paymentId);
            assert.equal(mockClient.createOrderCalls, 1);

            const conflict = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "idem-001")
                .send({ items: [{ id: "espresso", quantity: 3 }], expectedTotalInMinorUnits: 75000 });
            assert.equal(conflict.status, 409);
            assert.equal(conflict.body.code, "IDEMPOTENCY_CONFLICT");

            const fresh = await Product.findById(espresso._id).lean();
            assert.equal(fresh.demoStock, 8);
            assert.equal(fresh.stock, 100);
        });

        it("prevents overselling under concurrent reservation attempts", async () => {
            const [resA, resB] = await Promise.all([
                request(appEnabled)
                    .post("/api/payments/create-order")
                    .set("Authorization", `Bearer ${tokenA}`)
                    .set("Idempotency-Key", "race-a")
                    .send({ items: [{ id: "cappuccino", quantity: 2 }], expectedTotalInMinorUnits: 70000 }),
                request(appEnabled)
                    .post("/api/payments/create-order")
                    .set("Authorization", `Bearer ${tokenB}`)
                    .set("Idempotency-Key", "race-b")
                    .send({ items: [{ id: "cappuccino", quantity: 2 }], expectedTotalInMinorUnits: 70000 }),
            ]);

            const statuses = [resA.status, resB.status].sort();
            assert.deepEqual(statuses, [201, 409]);

            const fresh = await Product.findById(cappuccino._id).lean();
            assert.equal(fresh.demoStock, 0);
            assert.equal(fresh.stock, 100);
        });

        it("releases reservation on provider 4xx and flags reconciliation_required on ambiguous timeout", async () => {
            mockClient.nextCreateOrderBehavior = async () => {
                const e = new Error("Bad request from provider");
                e.statusCode = 400;
                throw e;
            };
            const rejected = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "prov-4xx")
                .send({ items: [{ id: "espresso", quantity: 2 }], expectedTotalInMinorUnits: 50000 });
            assert.equal(rejected.status, 502);

            const after4xx = await Product.findById(espresso._id).lean();
            assert.equal(after4xx.demoStock, 10);

            mockClient.nextCreateOrderBehavior = async () => {
                const e = new Error("Network timeout");
                e.statusCode = 504;
                throw e;
            };
            const uncertain = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "prov-timeout")
                .send({ items: [{ id: "espresso", quantity: 1 }], expectedTotalInMinorUnits: 25000 });
            assert.equal(uncertain.status, 503);
            assert.equal(uncertain.body.code, "RECONCILIATION_REQUIRED");

            const stuck = await Payment.findOne({ idempotencyKey: "prov-timeout" }).lean();
            assert.equal(stuck.status, "reconciliation_required");
        });
    });

    describe("Signature Verification & Order Finalization", () => {
        it("rejects invalid signature, wrong order ID, cross-user access, and authorized-only payments", async () => {
            await Cart.create({
                userId: customerA._id,
                items: [
                    { productId: espresso._id, productCode: "espresso", quantity: 1 },
                    { productId: cappuccino._id, productCode: "cappuccino", quantity: 1 },
                ],
            });

            const created = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "verify-guard-01")
                .send({ items: [{ id: "espresso", quantity: 1 }], expectedTotalInMinorUnits: 25000 });
            assert.equal(created.status, 201);

            const { paymentId } = created.body.payment;
            const { providerOrderId } = created.body.checkout;
            const providerPaymentId = "pay_test_auth_only";

            const crossUser = await request(appEnabled)
                .post("/api/payments/verify")
                .set("Authorization", `Bearer ${tokenB}`)
                .send({
                    paymentId,
                    razorpay_order_id: providerOrderId,
                    razorpay_payment_id: providerPaymentId,
                    razorpay_signature: mockClient.signPayment(providerOrderId, providerPaymentId),
                });
            assert.equal(crossUser.status, 404);

            const badOrder = await request(appEnabled)
                .post("/api/payments/verify")
                .set("Authorization", `Bearer ${tokenA}`)
                .send({
                    paymentId,
                    razorpay_order_id: "order_wrong",
                    razorpay_payment_id: providerPaymentId,
                    razorpay_signature: mockClient.signPayment("order_wrong", providerPaymentId),
                });
            assert.equal(badOrder.status, 400);

            const badSig = await request(appEnabled)
                .post("/api/payments/verify")
                .set("Authorization", `Bearer ${tokenA}`)
                .send({
                    paymentId,
                    razorpay_order_id: providerOrderId,
                    razorpay_payment_id: providerPaymentId,
                    razorpay_signature: "0".repeat(64),
                });
            assert.equal(badSig.status, 400);

            // Authorized-only creates no order yet
            mockClient.seedPayment({
                id: providerPaymentId,
                order_id: providerOrderId,
                amount: 25000,
                currency: "INR",
                status: "authorized",
            });
            const authOnly = await request(appEnabled)
                .post("/api/payments/verify")
                .set("Authorization", `Bearer ${tokenA}`)
                .send({
                    paymentId,
                    razorpay_order_id: providerOrderId,
                    razorpay_payment_id: providerPaymentId,
                    razorpay_signature: mockClient.signPayment(providerOrderId, providerPaymentId),
                });
            assert.equal(authOnly.status, 200);
            assert.equal(authOnly.body.finalized, false);
            assert.equal(await Order.countDocuments({}), 0);

            // Now capture and verify concurrently -> exactly 1 order, preserves unrelated cart item (cappuccino)
            mockClient.seedPayment({
                id: providerPaymentId,
                order_id: providerOrderId,
                amount: 25000,
                currency: "INR",
                status: "captured",
            });
            const [v1, v2] = await Promise.all([
                request(appEnabled)
                    .post("/api/payments/verify")
                    .set("Authorization", `Bearer ${tokenA}`)
                    .send({
                        paymentId,
                        razorpay_order_id: providerOrderId,
                        razorpay_payment_id: providerPaymentId,
                        razorpay_signature: mockClient.signPayment(providerOrderId, providerPaymentId),
                    }),
                request(appEnabled)
                    .post("/api/payments/verify")
                    .set("Authorization", `Bearer ${tokenA}`)
                    .send({
                        paymentId,
                        razorpay_order_id: providerOrderId,
                        razorpay_payment_id: providerPaymentId,
                        razorpay_signature: mockClient.signPayment(providerOrderId, providerPaymentId),
                    }),
            ]);
            assert.equal(v1.status, 200);
            assert.equal(v2.status, 200);
            assert.equal(await Order.countDocuments({}), 1);

            const order = await Order.findOne({}).lean();
            assert.equal(order.paymentStatus, "test_paid");
            assert.equal(order.paymentMode, "test");

            const cart = await Cart.findOne({ userId: customerA._id }).lean();
            assert.equal(cart.items.length, 1);
            assert.equal(cart.items[0].productCode, "cappuccino");
        });
    });

    describe("Webhooks, Expiry & Late Capture", () => {
        it("verifies raw-body signature, deduplicates events, and protects captured state from out-of-order failure", async () => {
            const created = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "wh-order-01")
                .send({ items: [{ id: "espresso", quantity: 1 }], expectedTotalInMinorUnits: 25000 });
            const { providerOrderId } = created.body.checkout;
            const providerPaymentId = "pay_test_wh_01";
            mockClient.seedPayment({
                id: providerPaymentId,
                order_id: providerOrderId,
                amount: 25000,
                currency: "INR",
                status: "captured",
            });

            const rawPayload = JSON.stringify({
                event: "payment.captured",
                payload: { payment: { entity: { id: providerPaymentId, order_id: providerOrderId, amount: 25000, currency: "INR", status: "captured" } } },
            });

            const missingSig = await request(appEnabled)
                .post("/api/payments/webhook/razorpay")
                .set("Content-Type", "application/json")
                .send(rawPayload);
            assert.equal(missingSig.status, 400);

            const badSig = await request(appEnabled)
                .post("/api/payments/webhook/razorpay")
                .set("Content-Type", "application/json")
                .set("x-razorpay-signature", "a".repeat(64))
                .send(rawPayload);
            assert.equal(badSig.status, 400);

            const validSig = mockClient.signWebhook(rawPayload);
            const firstWh = await request(appEnabled)
                .post("/api/payments/webhook/razorpay")
                .set("Content-Type", "application/json")
                .set("x-razorpay-signature", validSig)
                .set("x-razorpay-event-id", "evt_capture_01")
                .send(rawPayload);
            assert.equal(firstWh.status, 200);
            assert.equal(firstWh.body.status, "finalized");
            assert.equal(await Order.countDocuments({}), 1);

            const dupWh = await request(appEnabled)
                .post("/api/payments/webhook/razorpay")
                .set("Content-Type", "application/json")
                .set("x-razorpay-signature", validSig)
                .set("x-razorpay-event-id", "evt_capture_01")
                .send(rawPayload);
            assert.equal(dupWh.status, 200);
            assert.equal(dupWh.body.status, "duplicate_ignored");

            // Out-of-order payment.failed must not regress captured payment
            const failedPayload = JSON.stringify({
                event: "payment.failed",
                payload: { payment: { entity: { id: "pay_test_old_fail", order_id: providerOrderId, error_description: "Card declined" } } },
            });
            const failedWh = await request(appEnabled)
                .post("/api/payments/webhook/razorpay")
                .set("Content-Type", "application/json")
                .set("x-razorpay-signature", mockClient.signWebhook(failedPayload))
                .set("x-razorpay-event-id", "evt_fail_late")
                .send(failedPayload);
            assert.equal(failedWh.status, 200);

            const payment = await Payment.findOne({ providerOrderId }).lean();
            assert.equal(payment.status, "captured");
            assert.ok(payment.failedAttemptIds.includes("pay_test_old_fail"));
        });

        it("flags reconciliation_required if a payment is captured after its reservation expired", async () => {
            const created = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "late-cap-01")
                .send({ items: [{ id: "espresso", quantity: 1 }], expectedTotalInMinorUnits: 25000 });
            const { paymentId } = created.body.payment;
            const { providerOrderId } = created.body.checkout;

            await InventoryReservation.updateOne(
                { paymentId },
                { $set: { expiresAt: new Date(Date.now() - 60_000) } }
            );
            const swept = await reconcileExpiredReservations({ client: mockClient });
            assert.equal(swept.checked, 1);
            assert.equal(swept.results[0].action, "expired_released");

            const providerPaymentId = "pay_test_late_01";
            mockClient.seedPayment({
                id: providerPaymentId,
                order_id: providerOrderId,
                amount: 25000,
                currency: "INR",
                status: "captured",
            });
            const lateRes = await request(appEnabled)
                .post("/api/payments/verify")
                .set("Authorization", `Bearer ${tokenA}`)
                .send({
                    paymentId,
                    razorpay_order_id: providerOrderId,
                    razorpay_payment_id: providerPaymentId,
                    razorpay_signature: mockClient.signPayment(providerOrderId, providerPaymentId),
                });
            assert.equal(lateRes.status, 200);
            assert.equal(lateRes.body.reconciliationRequired, true);
            assert.equal(lateRes.body.payment.status, "reconciliation_required");
        });
    });

    describe("Admin Test Refunds & Phase 9 Analytics Separation", () => {
        it("enforces admin-only refund, idempotency, remaining balance, and excludes test value from real revenue", async () => {
            const created = await request(appEnabled)
                .post("/api/payments/create-order")
                .set("Authorization", `Bearer ${tokenA}`)
                .set("Idempotency-Key", "refund-01")
                .send({ items: [{ id: "espresso", quantity: 2 }], expectedTotalInMinorUnits: 50000 });
            const { paymentId } = created.body.payment;
            const { providerOrderId } = created.body.checkout;
            const providerPaymentId = "pay_test_refund_01";
            mockClient.seedPayment({
                id: providerPaymentId,
                order_id: providerOrderId,
                amount: 50000,
                currency: "INR",
                status: "captured",
            });
            await request(appEnabled)
                .post("/api/payments/verify")
                .set("Authorization", `Bearer ${tokenA}`)
                .send({
                    paymentId,
                    razorpay_order_id: providerOrderId,
                    razorpay_payment_id: providerPaymentId,
                    razorpay_signature: mockClient.signPayment(providerOrderId, providerPaymentId),
                });

            // Analytics separation BEFORE refund
            const overview = await getBusinessOverview({ preset: "last_30d" });
            assert.equal(overview.verifiedPaidRevenue, 0);
            assert.equal(overview.testModeOrders, 1);
            assert.equal(overview.simulatedTestPaymentValue, 500);

            const dash = await getDashboardOverview();
            assert.equal(dash.metrics.verifiedRevenue, 0);
            assert.equal(dash.metrics.testModeOrders, 1);
            assert.equal(dash.metrics.simulatedTestPaymentValue, 500);

            // Customer cannot refund
            const custRefund = await request(appEnabled)
                .post(`/api/admin/payments/${paymentId}/refund`)
                .set("Authorization", `Bearer ${tokenA}`)
                .send({ amountInMinorUnits: 20000, refundKey: "rfnd-key-1", confirmTestRefund: true });
            assert.equal(custRefund.status, 403);

            // Admin partial refund + idempotent replay
            const partial = await request(appEnabled)
                .post(`/api/admin/payments/${paymentId}/refund`)
                .set("Authorization", `Bearer ${tokenAdmin}`)
                .send({ amountInMinorUnits: 20000, refundKey: "rfnd-key-1", reason: "Test partial refund", confirmTestRefund: true });
            assert.equal(partial.status, 201);
            assert.equal(partial.body.paymentStatus, "partially_refunded");

            const replay = await request(appEnabled)
                .post(`/api/admin/payments/${paymentId}/refund`)
                .set("Authorization", `Bearer ${tokenAdmin}`)
                .send({ amountInMinorUnits: 20000, refundKey: "rfnd-key-1", reason: "Retry", confirmTestRefund: true });
            assert.equal(replay.status, 200);
            assert.equal(replay.body.idempotentReplay, true);
            assert.equal(mockClient.createRefundCalls, 1);

            // Reject refund exceeding remaining balance (30000)
            const tooMuch = await request(appEnabled)
                .post(`/api/admin/payments/${paymentId}/refund`)
                .set("Authorization", `Bearer ${tokenAdmin}`)
                .send({ amountInMinorUnits: 40000, refundKey: "rfnd-key-2", confirmTestRefund: true });
            assert.equal(tooMuch.status, 409);

            // Refund does NOT touch inventory
            const fresh = await Product.findById(espresso._id).lean();
            assert.equal(fresh.demoStock, 8);
            assert.equal(fresh.stock, 100);
        });
    });
});
