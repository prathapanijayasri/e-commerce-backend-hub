/**
 * DEVELOPMENT-ONLY ISOLATED BROWSER TESTING SERVER
 *
 * - NEVER reads backend/.env
 * - NEVER connects to MongoDB Atlas or any non-local URI
 * - NEVER calls Razorpay or Gemini APIs
 * - Starts an in-memory MongoMemoryReplSet (transaction-capable)
 * - Uses disposable runtime-generated secrets and synthetic fixtures
 *
 * Usage:
 *   Mode A (payments disabled, Demo Checkout only):
 *     node backend/scripts/startIsolatedBrowserTest.js
 *
 *   Mode B (mocked Razorpay Test Mode, zero external provider calls):
 *     node backend/scripts/startIsolatedBrowserTest.js --mock-payments
 */

if (process.env.NODE_ENV === "production") {
    console.error("[ISOLATED] REFUSED: Cannot run isolated browser test server in production mode.");
    process.exit(1);
}

const crypto = require("crypto");
const http = require("http");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const MOCK_PAYMENTS = process.argv.includes("--mock-payments");
const MOCK_AI = process.argv.includes("--mock-ai");
const PORT = 5001;

// Explicitly override environment BEFORE loading any app modules so backend/.env is never used
process.env.NODE_ENV = "development";
process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.GEMINI_API_KEY = "";
process.env.RAZORPAY_ENABLED = "false";
process.env.RAZORPAY_MODE = "test";
process.env.RAZORPAY_KEY_ID = "";
process.env.RAZORPAY_KEY_SECRET = "";
process.env.RAZORPAY_WEBHOOK_SECRET = "";

const { createApp } = require("../app");
const { initRealtimeServer } = require("../realtime/socketServer");
const { SEED_PRODUCTS } = require("../data/catalog");
const User = require("../models/User");
const Product = require("../models/Product");
const Cart = require("../models/Cart");
const Order = require("../models/Order");
const Payment = require("../models/Payment");
const {
    computePaymentSignature,
    computeWebhookSignature,
    safeCompareHexSignature,
} = require("../services/payments/razorpayClient");

function assertLocalMongoUri(uri) {
    const isLocal = /^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|\?|$)/i.test(String(uri || ""));
    if (!isLocal) {
        throw new Error("[ISOLATED] FAIL-CLOSED: Non-local MongoDB URI detected. Aborting immediately.");
    }
}

function createInMemoryMockRazorpayClient(keySecret, webhookSecret) {
    let orderSeq = 1;
    let paymentSeq = 1;
    let refundSeq = 1;
    const orders = new Map();
    const payments = new Map();

    return {
        getProviderName: () => "razorpay",
        getPublicKeyId: () => "rzp_test_IsolatedMock01",
        async createOrder({ amountInMinorUnits, currency, receipt, notes }) {
            const id = `order_mock_${String(orderSeq++).padStart(4, "0")}`;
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
        seedPayment(paymentObj) {
            payments.set(paymentObj.id, paymentObj);
            return paymentObj;
        },
        nextPaymentId() {
            return `pay_mock_${String(paymentSeq++).padStart(4, "0")}`;
        },
        async createRefund({ providerPaymentId, amountInMinorUnits, notes }) {
            return {
                id: `rfnd_mock_${String(refundSeq++).padStart(4, "0")}`,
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
    };
}

function createDeterministicMockAiClient() {
    return {
        models: {
            async generateContent({ contents }) {
                const last = Array.isArray(contents) ? contents[contents.length - 1] : null;
                const parts = last?.parts || [];
                const fnResp = parts.find((p) => p && p.functionResponse);

                if (fnResp) {
                    const name = fnResp.functionResponse.name;
                    const resp = fnResp.functionResponse.response || {};
                    if (name === "searchMenu") {
                        const list = Array.isArray(resp.products) ? resp.products : [];
                        const names = list.slice(0, 4).map((p) => `${p.name} (₹${p.price})`).join(", ");
                        return {
                            candidates: [{
                                content: {
                                    role: "model",
                                    parts: [{ text: names ? `[Simulated AI] Here are matching drinks from the live isolated catalog: ${names}.` : "[Simulated AI] No drinks matched that filter." }],
                                },
                            }],
                        };
                    }
                    if (name === "getCart") {
                        const count = Number(resp.itemCount || 0);
                        return {
                            candidates: [{
                                content: {
                                    role: "model",
                                    parts: [{ text: count > 0 ? `[Simulated AI] You currently have ${count} item(s) in your cart (₹${resp.total || 0}).` : "[Simulated AI] Your cart is currently empty." }],
                                },
                            }],
                        };
                    }
                    return {
                        candidates: [{
                            content: {
                                role: "model",
                                parts: [{ text: "[Simulated AI] Tool completed through the real isolated agent pipeline." }],
                            },
                        }],
                    };
                }

                const userText = String(parts.find((p) => typeof p?.text === "string")?.text || "").toLowerCase();
                if (userText.includes("under 300") || userText.includes("recommend") || userText.includes("menu")) {
                    return {
                        candidates: [{
                            content: {
                                role: "model",
                                parts: [{
                                    functionCall: {
                                        name: "searchMenu",
                                        args: userText.includes("under 300") ? { maxPrice: 299, limit: 5 } : { limit: 4 },
                                    },
                                }],
                            },
                        }],
                    };
                }
                if (userText.includes("cart")) {
                    return {
                        candidates: [{
                            content: {
                                role: "model",
                                parts: [{ functionCall: { name: "getCart", args: {} } }],
                            },
                        }],
                    };
                }
                return {
                    candidates: [{
                        content: {
                            role: "model",
                            parts: [{ text: "[Simulated AI] Hello! Try asking 'Recommend something under 300 rupees.' or 'Show my cart.' (Zero live Gemini calls)." }],
                        },
                    }],
                };
            },
        },
    };
}

function createDeterministicMockAnalystClient() {
    return {
        models: {
            async generateContent({ contents }) {
                const last = Array.isArray(contents) ? contents[contents.length - 1] : null;
                const parts = last?.parts || [];
                const fnResp = parts.find((p) => p && p.functionResponse);

                if (fnResp) {
                    const name = fnResp.functionResponse.name;
                    const resp = fnResp.functionResponse.response || {};
                    const note = resp.disclosureNote || resp.status || "Completed";
                    return {
                        candidates: [{
                            content: {
                                role: "model",
                                parts: [{
                                    text: `[Simulated Analyst] Executed read-only tool ${name} (${note}). All numeric figures are derived from verified MongoDB aggregations in the isolated test database.`,
                                }],
                            },
                        }],
                    };
                }

                const userText = String(parts.find((p) => typeof p?.text === "string")?.text || "").toLowerCase();
                let toolName = "getBusinessOverview";
                let args = { preset: "last_30d" };
                if (/top|popular|product/.test(userText)) toolName = "getTopProducts";
                else if (/stock|inventory|low/.test(userText)) toolName = "getInventoryInsights";
                else if (/trend|daily|weekly/.test(userText)) toolName = "getOrderTrends";
                else if (/compare|week|month|previous/.test(userText)) {
                    toolName = "compareBusinessPeriods";
                    args = { comparisonPreset: "this_week_vs_prev_week" };
                } else if (/customer|cohort|retention/.test(userText)) {
                    toolName = "getCustomerInsights";
                    args = { preset: "previous_month" };
                }

                return {
                    candidates: [{
                        content: {
                            role: "model",
                            parts: [{ functionCall: { name: toolName, args } }],
                        },
                    }],
                };
            },
        },
    };
}

async function seedSyntheticData() {
    const productDocs = await Product.insertMany(
        SEED_PRODUCTS.map((p) => ({
            ...p,
            price: p.priceInMinorUnits / 100,
            stock: 0,
            demoStock: 50,
            lowStockThreshold: 5,
            isAvailable: true,
            status: "active",
            isArchived: false,
        }))
    );

    const customerPassword = `DemoCust-${crypto.randomBytes(4).toString("hex")}`;
    const adminPassword = `DemoAdmin-${crypto.randomBytes(4).toString("hex")}`;

    const [customerHash, adminHash] = await Promise.all([
        bcrypt.hash(customerPassword, 10),
        bcrypt.hash(adminPassword, 10),
    ]);

    const [customer, admin] = await User.create([
        {
            name: "Synthetic Customer",
            email: "customer@local.test",
            password: customerHash,
            role: "customer",
        },
        {
            name: "Synthetic Admin",
            email: "admin@local.test",
            password: adminHash,
            role: "admin",
        },
    ]);

    const espresso = productDocs.find((p) => p.productCode === "espresso") || productDocs[0];
    const cappuccino = productDocs.find((p) => p.productCode === "cappuccino") || productDocs[1];

    await Cart.create({
        userId: customer._id,
        items: [
            { productId: espresso._id, productCode: espresso.productCode, quantity: 1 },
            { productId: cappuccino._id, productCode: cappuccino.productCode, quantity: 1 },
        ],
    });

    // 1 demo_unpaid order
    await Order.create({
        orderNumber: "SS-ISO-DEMO-001",
        userId: customer._id,
        idempotencyKey: "iso-demo-001",
        items: [
            {
                id: espresso.productCode,
                productCode: espresso.productCode,
                productId: espresso._id,
                name: espresso.name,
                quantity: 1,
                price: espresso.priceInMinorUnits / 100,
                unitPriceInMinorUnits: espresso.priceInMinorUnits,
                lineTotalInMinorUnits: espresso.priceInMinorUnits,
                lineTotal: espresso.priceInMinorUnits / 100,
            },
        ],
        total: espresso.priceInMinorUnits / 100,
        totalInMinorUnits: espresso.priceInMinorUnits,
        currency: "INR",
        paymentStatus: "demo_unpaid",
        inventoryPool: "demo",
        status: "placed",
        statusVersion: 1,
        statusHistory: [{ status: "placed", note: "Synthetic isolated demo order.", changedAt: new Date() }],
    });

    // 1 synthetic captured test_paid order + payment record (consistent snapshotItems)
    const testQty = 1;
    const testUnitMinor = cappuccino.priceInMinorUnits;
    const testLineMinor = testUnitMinor * testQty;
    const testSnapshotItems = [
        {
            id: cappuccino.productCode,
            productCode: cappuccino.productCode,
            productId: cappuccino._id,
            name: cappuccino.name,
            quantity: testQty,
            unitPriceInMinorUnits: testUnitMinor,
            price: testUnitMinor / 100,
            lineTotalInMinorUnits: testLineMinor,
            lineTotal: testLineMinor / 100,
        },
    ];

    const testOrder = await Order.create({
        orderNumber: "SS-ISO-TEST-001",
        userId: customer._id,
        idempotencyKey: "iso-test-001",
        items: testSnapshotItems,
        total: testLineMinor / 100,
        totalInMinorUnits: testLineMinor,
        currency: "INR",
        paymentStatus: "test_paid",
        paymentMode: "test",
        providerOrderId: "order_mock_seed_001",
        providerPaymentId: "pay_mock_seed_001",
        inventoryPool: "demo",
        status: "preparing",
        statusVersion: 3,
        statusHistory: [
            { status: "placed", note: "Synthetic simulated Test Mode payment.", changedAt: new Date(Date.now() - 600_000) },
            { status: "confirmed", note: "Synthetic order confirmed.", changedAt: new Date(Date.now() - 300_000) },
            { status: "preparing", note: "Barista preparing drink.", changedAt: new Date() },
        ],
    });

    const createdPayment = await Payment.create({
        userId: customer._id,
        orderId: testOrder._id,
        provider: "razorpay",
        mode: "test",
        receipt: "ss_iso_seed_001",
        providerOrderId: "order_mock_seed_001",
        providerPaymentId: "pay_mock_seed_001",
        amountInMinorUnits: testLineMinor,
        currency: "INR",
        status: "captured",
        refundStatus: "none",
        idempotencyKey: "iso-pay-seed-001",
        requestHash: "iso-seed-hash",
        snapshotItems: testSnapshotItems,
        verifiedAt: new Date(),
        capturedAt: new Date(),
        finalizedAt: new Date(),
        statusHistory: [
            { status: "captured", source: "iso_seed", note: "Synthetic captured Test Mode payment.", changedAt: new Date() },
        ],
    });

    await Order.updateOne({ _id: testOrder._id }, { $set: { paymentId: createdPayment._id } });

    // 1 raw legacy order without paymentStatus
    await Order.collection.insertOne({
        userId: customer._id,
        items: [{ id: "espresso", name: "Espresso", quantity: 1, price: 200 }],
        total: 200,
        createdAt: new Date(Date.now() - 86_400_000),
        updatedAt: new Date(Date.now() - 86_400_000),
    });

    return {
        customerEmail: customer.email,
        customerPassword,
        adminEmail: admin.email,
        adminPassword,
        productCount: productDocs.length,
    };
}

let activeReplSet = null;
let activeServer = null;

async function cleanupResources() {
    if (activeServer) {
        await new Promise((resolve) => activeServer.close(() => resolve())).catch(() => {});
        activeServer = null;
    }
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect().catch(() => {});
    }
    if (activeReplSet) {
        await activeReplSet.stop().catch(() => {});
        activeReplSet = null;
    }
}

async function main() {
    console.log("[ISOLATED] Starting in-memory MongoMemoryReplSet (transaction-capable)...");
    const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    activeReplSet = replSet;
    const uri = replSet.getUri();
    assertLocalMongoUri(uri);

    await mongoose.connect(uri);
    const dbHost = mongoose.connection.host;
    console.log(`[ISOLATED] Connected to isolated local MongoDB host=${dbHost} db=${mongoose.connection.name}`);

    const seeded = await seedSyntheticData();

    const appOptions = {};
    if (MOCK_PAYMENTS) {
        const mockKeySecret = crypto.randomBytes(16).toString("hex");
        const mockWebhookSecret = crypto.randomBytes(16).toString("hex");
        const mockClient = createInMemoryMockRazorpayClient(mockKeySecret, mockWebhookSecret);
        const { verifyToken } = require("../middleware/auth");

        appOptions.paymentClient = mockClient;
        appOptions.paymentConfigOverride = {
            enabled: true,
            mode: "test",
            mockGateway: true,
            keyId: "rzp_test_IsolatedMock01",
            keySecret: mockKeySecret,
            webhookSecret: mockWebhookSecret,
            reservationTtlMinutes: 15,
            currency: "INR",
        };
        appOptions.beforeNotFound = (app) => {
            app.post("/api/dev/mock-razorpay/simulate", verifyToken, async (req, res, next) => {
                try {
                    const { paymentId, outcome } = req.body || {};
                    const ALLOWED_OUTCOMES = new Set(["success", "pending", "failed", "dismiss"]);
                    if (!ALLOWED_OUTCOMES.has(outcome)) {
                        return res.status(400).json({ message: "Invalid simulation outcome.", code: "INVALID_OUTCOME" });
                    }
                    if (!mongoose.Types.ObjectId.isValid(paymentId)) {
                        return res.status(404).json({ message: "Payment not found.", code: "PAYMENT_NOT_FOUND" });
                    }
                    const payment = await Payment.findOne({ _id: paymentId, userId: req.user.id }).lean();
                    if (!payment || !payment.providerOrderId) {
                        return res.status(404).json({ message: "Mock payment order not found.", code: "PAYMENT_NOT_FOUND" });
                    }
                    const TERMINAL_OR_CAPTURED = new Set(["captured", "refund_pending", "partially_refunded", "refunded"]);
                    if (TERMINAL_OR_CAPTURED.has(payment.status)) {
                        return res.status(409).json({
                            message: "Cannot simulate state change on an already captured or refunded payment.",
                            code: "INVALID_STATE_TRANSITION",
                        });
                    }
                    if (outcome === "failed") {
                        return res.status(200).json({
                            outcome: "failed",
                            error: { description: "Simulated bank decline in isolated Test Mode." },
                        });
                    }
                    if (outcome === "dismiss") {
                        return res.status(200).json({ outcome: "dismiss" });
                    }
                    const status = outcome === "pending" ? "authorized" : "captured";
                    const providerPaymentId = mockClient.nextPaymentId();
                    mockClient.seedPayment({
                        id: providerPaymentId,
                        order_id: payment.providerOrderId,
                        amount: payment.amountInMinorUnits,
                        currency: payment.currency,
                        status,
                    });
                    const signature = computePaymentSignature({
                        orderId: payment.providerOrderId,
                        paymentId: providerPaymentId,
                        keySecret: mockKeySecret,
                    });
                    return res.status(200).json({
                        outcome: status === "captured" ? "success" : "pending",
                        razorpay_order_id: payment.providerOrderId,
                        razorpay_payment_id: providerPaymentId,
                        razorpay_signature: signature,
                    });
                } catch (err) {
                    return next(err);
                }
            });
        };
    } else {
        appOptions.paymentConfigOverride = {
            enabled: false,
            mode: "test",
            keyId: "",
            keySecret: "",
            webhookSecret: "",
            reservationTtlMinutes: 15,
            currency: "INR",
        };
    }

    if (MOCK_AI) {
        process.env.GEMINI_API_KEY = "mock-isolated-key-no-live-calls";
        appOptions.aiClient = createDeterministicMockAiClient();
        appOptions.analystAiClient = createDeterministicMockAnalystClient();
    }

    const app = createApp(appOptions);
    const server = http.createServer(app);
    activeServer = server;
    initRealtimeServer(server);

    server.listen(PORT, "127.0.0.1", () => {
        console.log("==============================================================");
        console.log(" SIP & SOOTHE — ISOLATED BROWSER TESTING SERVER");
        console.log("==============================================================");
        console.log(` Backend URL       : http://127.0.0.1:${PORT}`);
        console.log(` Frontend URL      : http://localhost:8081 (run separately)`);
        console.log(` Database          : MongoMemoryReplSet (isolated, host=${dbHost})`);
        console.log(` Payments Mode     : ${MOCK_PAYMENTS ? "MOCKED TEST MODE (0 external calls)" : "DISABLED (Demo Checkout only)"}`);
        console.log(` Gemini AI Live    : ${MOCK_AI ? "MOCKED DETERMINISTIC AI (0 live calls)" : "DISABLED"}`);
        console.log(` Seeded Products   : ${seeded.productCount} (demoStock=50, real stock=0)`);
        console.log(` Customer Login    : ${seeded.customerEmail} / ${seeded.customerPassword}`);
        console.log(` Admin Login       : ${seeded.adminEmail} / ${seeded.adminPassword}`);
        console.log("==============================================================");
        console.log(" Press Ctrl+C to stop and destroy all synthetic in-memory data.");
    });

    const shutdown = async () => {
        console.log("\n[ISOLATED] Shutting down and destroying in-memory database...");
        await cleanupResources();
        process.exit(0);
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

main().catch(async (err) => {
    console.error("[ISOLATED] Failed to start:", err.message);
    await cleanupResources();
    process.exit(1);
});
