const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const request = require("supertest");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const TEST_JWT_SECRET = crypto.randomBytes(32).toString("hex");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = TEST_JWT_SECRET;

const { createApp } = require("../app");
const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const AdminAuditLog = require("../models/AdminAuditLog");
const { executeAnalystTool } = require("../ai/businessAnalyst/analystToolExecutor");
const { ANALYST_TOOLS } = require("../ai/businessAnalyst/analystToolRegistry");
const { TOOLS: BARISTA_TOOLS } = require("../ai/toolRegistry");
const {
    getBusinessOverview,
    getOrderTrends,
    getTopProducts,
    getCategoryPerformance,
    getInventoryInsights,
    getPeakOrderingHours,
    getCustomerInsights,
    getCustomerRetention,
    getProductCombinations,
    compareBusinessPeriods,
    getFulfillmentInsights,
    getCancellationInsights,
} = require("../services/analytics/businessAnalyticsService");
const { escapeCsvCell } = require("../services/analytics/analyticsExportService");

function signToken(user, expiresIn = "1h", roleOverride = null) {
    return jwt.sign(
        { id: user._id.toString(), role: roleOverride || user.role },
        TEST_JWT_SECRET,
        { expiresIn }
    );
}

describe("Phase 9 — AI Business Analytics & Admin Assistant", () => {
    let replSet;
    let adminUser;
    let customerUser;
    let customer2;
    let adminToken;
    let customerToken;

    before(async () => {
        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        await mongoose.connect(replSet.getUri());
    });

    after(async () => {
        await mongoose.disconnect();
        await replSet.stop();
    });

    beforeEach(async () => {
        await Promise.all([
            User.deleteMany({}),
            Product.deleteMany({}),
            Order.deleteMany({}),
            AdminAuditLog.deleteMany({}),
        ]);

        [adminUser, customerUser, customer2] = await User.create([
            { name: "Admin User", email: "admin@example.com", password: "hashedpassword1", role: "admin" },
            { name: "Alice Private", email: "alice@example.com", password: "hashedpassword2", role: "customer" },
            { name: "Bob Private", email: "bob@example.com", password: "hashedpassword3", role: "customer" },
        ]);
        adminToken = signToken(adminUser);
        customerToken = signToken(customerUser);

        await Product.create([
            {
                productCode: "espresso",
                name: "Espresso",
                description: "Bold shot",
                category: "Hot Coffee",
                priceInMinorUnits: 30000, // Current price ₹300 (higher than historical ₹250 snapshot!)
                currency: "INR",
                image: "/espresso.jpg",
                stock: 0,
                demoStock: 4,
                lowStockThreshold: 5,
                isAvailable: true,
                status: "active",
            },
            {
                productCode: "cappuccino",
                name: "Cappuccino",
                description: "Milk foam",
                category: "Hot Coffee",
                priceInMinorUnits: 35000,
                currency: "INR",
                image: "/cappuccino.jpg",
                stock: 0,
                demoStock: 20,
                lowStockThreshold: 5,
                isAvailable: true,
                status: "active",
            },
            {
                productCode: "iced-matcha",
                name: "Iced Matcha",
                description: "Cold matcha",
                category: "Cold Drinks",
                priceInMinorUnits: 40000,
                currency: "INR",
                image: "/matcha.jpg",
                stock: 0,
                demoStock: 0,
                lowStockThreshold: 5,
                isAvailable: false,
                status: "active",
            },
        ]);

        const now = Date.now();
        const day = 86400000;

        await Order.create([
            {
                orderNumber: "SS-TEST-001",
                idempotencyKey: "p9-idem-001",
                userId: customerUser._id,
                items: [
                    { id: "espresso", productCode: "espresso", name: "Espresso", quantity: 2, unitPriceInMinorUnits: 25000, price: 250, lineTotalInMinorUnits: 50000, lineTotal: 500 },
                    { id: "cappuccino", productCode: "cappuccino", name: "Cappuccino", quantity: 1, unitPriceInMinorUnits: 35000, price: 350, lineTotalInMinorUnits: 35000, lineTotal: 350 },
                ],
                total: 850,
                totalInMinorUnits: 85000,
                currency: "INR",
                paymentStatus: "demo_unpaid",
                inventoryPool: "demo",
                status: "completed",
                statusHistory: [
                    { status: "placed", changedAt: new Date(now - 2 * day) },
                    { status: "confirmed", changedAt: new Date(now - 2 * day + 2 * 60000) },
                    { status: "preparing", changedAt: new Date(now - 2 * day + 5 * 60000) },
                    { status: "ready_for_pickup", changedAt: new Date(now - 2 * day + 10 * 60000) },
                    { status: "completed", changedAt: new Date(now - 2 * day + 15 * 60000) },
                ],
                createdAt: new Date(now - 2 * day),
            },
            {
                orderNumber: "SS-TEST-002",
                idempotencyKey: "p9-idem-002",
                userId: customer2._id,
                items: [
                    { id: "cappuccino", productCode: "cappuccino", name: "Cappuccino", quantity: 1, unitPriceInMinorUnits: 35000, price: 350, lineTotalInMinorUnits: 35000, lineTotal: 350 },
                    { id: "espresso", productCode: "espresso", name: "Espresso", quantity: 1, unitPriceInMinorUnits: 25000, price: 250, lineTotalInMinorUnits: 25000, lineTotal: 250 },
                ],
                total: 600,
                totalInMinorUnits: 60000,
                currency: "INR",
                paymentStatus: "demo_unpaid",
                inventoryPool: "demo",
                status: "cancelled",
                statusHistory: [
                    { status: "placed", changedAt: new Date(now - day) },
                    { status: "cancelled", changedAt: new Date(now - day + 5 * 60000), note: "Private alice@example.com note" },
                ],
                createdAt: new Date(now - day),
            },
        ]);

        // Historical prior order for returning customer check (outside last 7 days)
        await Order.create({
            orderNumber: "SS-TEST-OLD",
            idempotencyKey: "p9-idem-old",
            userId: customerUser._id,
            items: [
                { id: "espresso", productCode: "espresso", name: "Espresso", quantity: 1, unitPriceInMinorUnits: 25000, price: 250, lineTotalInMinorUnits: 25000, lineTotal: 250 },
            ],
            total: 250,
            totalInMinorUnits: 25000,
            currency: "INR",
            paymentStatus: "demo_unpaid",
            inventoryPool: "demo",
            status: "completed",
            createdAt: new Date(now - 20 * day),
        });

        // Raw legacy order missing status & paymentStatus
        await Order.collection.insertOne({
            userId: customer2._id,
            items: [{ id: "espresso", name: "Espresso", quantity: 1, price: 250 }],
            total: 250,
            createdAt: new Date(now - day),
        });
    });

    it("enforces strict admin authorization, role revocation, and private no-store headers", async () => {
        const app = createApp();

        assert.equal((await request(app).get("/api/admin/analyst/capabilities")).status, 401);
        assert.equal(
            (await request(app).get("/api/admin/analyst/capabilities").set("Authorization", "Bearer invalid.jwt")).status,
            401
        );
        const expired = signToken(adminUser, "-10s");
        assert.equal(
            (await request(app).get("/api/admin/analyst/capabilities").set("Authorization", `Bearer ${expired}`)).status,
            401
        );
        // Customer JWT rejected
        assert.equal(
            (await request(app).post("/api/admin/analyst/chat").set("Authorization", `Bearer ${customerToken}`).send({ message: "overview" })).status,
            403
        );
        // Forged admin role claim inside customer JWT still rejected by DB lookup
        const forged = signToken(customerUser, "1h", "admin");
        assert.equal(
            (await request(app).get("/api/admin/analytics/export?reportType=business_overview").set("Authorization", `Bearer ${forged}`)).status,
            403
        );

        // Valid admin succeeds with private, no-store
        const ok = await request(app)
            .get("/api/admin/analyst/capabilities")
            .set("Authorization", `Bearer ${adminToken}`);
        assert.equal(ok.status, 200);
        assert.equal(ok.headers["cache-control"], "private, no-store");
        assert.equal(ok.body.tools.length, 12);

        // Demoted admin rejected immediately
        await User.updateOne({ _id: adminUser._id }, { $set: { role: "customer" } });
        assert.equal(
            (await request(app).get("/api/admin/analyst/capabilities").set("Authorization", `Bearer ${adminToken}`)).status,
            403
        );
    });

    it("keeps customer AI Barista and Admin Business Analyst tool registries strictly isolated", async () => {
        const analystNames = new Set(Object.keys(ANALYST_TOOLS));
        const baristaNames = new Set(Object.keys(BARISTA_TOOLS || {}));

        for (const name of analystNames) {
            assert.equal(baristaNames.has(name), false, `Customer Barista must NOT have ${name}`);
        }
        assert.equal(analystNames.has("addToCart"), false);
        assert.equal(analystNames.has("removeFromCart"), false);
        assert.equal(analystNames.has("updateCart"), false);

        const unknown = await executeAnalystTool({
            toolName: "deleteAllOrders",
            rawArgs: {},
            user: { id: adminUser._id.toString(), role: "admin" },
        });
        assert.equal(unknown.ok, false);
        assert.equal(unknown.code, "UNKNOWN_TOOL");

        const mongoOp = await executeAnalystTool({
            toolName: "getBusinessOverview",
            rawArgs: { $where: "function(){return true}" },
            user: { id: adminUser._id.toString(), role: "admin" },
        });
        assert.equal(mongoOp.ok, false);
        assert.equal(mongoOp.code, "FORBIDDEN_QUERY_OPERATOR");

        const nonAdmin = await executeAnalystTool({
            toolName: "getBusinessOverview",
            rawArgs: {},
            user: { id: customerUser._id.toString(), role: "customer" },
        });
        assert.equal(nonAdmin.ok, false);
        assert.equal(nonAdmin.code, "ADMIN_REQUIRED");
    });

    it("computes accurate grounded analytics across all 12 services without PII", async () => {
        const overview = await getBusinessOverview({ preset: "last_30d" });
        assert.equal(overview.totalOrders, 4);
        assert.equal(overview.completedOrders, 2);
        assert.equal(overview.cancelledOrders, 1);
        assert.equal(overview.legacyUnknownOrders, 1);
        assert.equal(overview.verifiedPaidRevenue, 0);
        assert.equal(overview.demoOrderValue, 1100); // 850 + 250 (cancelled excluded)

        const trends = await getOrderTrends({ preset: "last_7d", granularity: "daily" });
        assert.equal(trends.series.length, 7);

        // Historical price snapshot used (₹250, NOT current catalog ₹300!)
        // Non-cancelled espresso qty: 2 (SS-TEST-001) + 1 (SS-TEST-OLD) + 1 (legacy) = 4
        // demoOrderValue excludes legacy/cancelled -> 3 * ₹250 = ₹750
        const top = await getTopProducts({ preset: "last_30d", rankBy: "quantity", limit: 5 });
        const espresso = top.items.find((i) => i.productCode === "espresso");
        assert.equal(espresso.quantity, 4);
        assert.equal(espresso.demoOrderValue, 750);

        const cats = await getCategoryPerformance({ preset: "last_30d" });
        assert.ok(cats.categories.length >= 1);

        const inv = await getInventoryInsights({ preset: "last_30d" });
        assert.equal(inv.summary.outOfStockDemo, 1);
        assert.equal(inv.summary.lowStockDemo, 1);

        const peak = await getPeakOrderingHours({ preset: "last_30d" });
        assert.equal(peak.byHour.length, 24);
        assert.equal(peak.byDayOfWeek.length, 7);

        const cust = await getCustomerInsights({ preset: "last_30d" });
        const custStr = JSON.stringify(cust);
        assert.ok(!custStr.includes("alice@example.com"));
        assert.ok(!custStr.includes("Alice Private"));
        assert.equal(cust.newOrderingCustomers, "unavailable_overlapping_range");
        assert.equal(cust.dataStatus, "restricted_date_range");

        const ret = await getCustomerRetention({ preset: "last_7d" });
        assert.equal(ret.cohortRetentionAvailable, false);

        const combos = await getProductCombinations({ preset: "last_30d" });
        assert.equal(combos.combinations.length, 1);
        assert.equal(combos.combinations[0].productACode, "cappuccino");
        assert.equal(combos.combinations[0].productBCode, "espresso");
        assert.equal(combos.combinations[0].coOccurrenceCount, 1); // cancelled excluded

        const comp = await compareBusinessPeriods({ comparisonPreset: "last_7d_vs_prev_7d" });
        assert.equal(comp.metrics.totalOrders.current, 3);

        const fulfill = await getFulfillmentInsights({ preset: "last_30d" });
        assert.equal(fulfill.durationsMinutes.completion.average, 15);
        assert.equal(fulfill.statusCounts.legacy_unknown, 1);

        const cancel = await getCancellationInsights({ preset: "last_30d" });
        assert.equal(cancel.cancelledOrders, 1);
        assert.ok(!JSON.stringify(cancel).includes("alice@example.com"));

        // Zero-baseline percentageChange must be null (never Infinity / 100)
        const zeroComp = await compareBusinessPeriods({
            comparisonPreset: "custom",
            startDate: "2026-01-10",
            endDate: "2026-01-15",
        });
        assert.equal(zeroComp.metrics.totalOrders.percentageChange, null);

        // Excessive date range (> 366 days) rejected
        await assert.rejects(
            () => getBusinessOverview({ preset: "custom", startDate: "2024-01-01", endDate: "2026-01-01" }),
            (err) => err.code === "DATE_RANGE_TOO_LARGE"
        );
    });

    it("handles mocked Gemini tool-calling, blocks ungrounded numbers, enforces safety, and falls back safely", async () => {
        // 1. Mocked valid tool-calling loop
        let callIdx = 0;
        const mockAi = {
            models: {
                async generateContent() {
                    callIdx += 1;
                    if (callIdx === 1) {
                        return {
                            candidates: [{
                                content: {
                                    role: "model",
                                    parts: [{ functionCall: { id: "fc-1", name: "getBusinessOverview", args: { preset: "last_30d" } } }],
                                },
                            }],
                            functionCalls: [{ id: "fc-1", name: "getBusinessOverview", args: { preset: "last_30d" } }],
                        };
                    }
                    return {
                        candidates: [{
                            content: { role: "model", parts: [{ text: "There were 4 total orders and demo order value was ₹1100. Verified revenue is ₹0." }] },
                        }],
                    };
                },
            },
        };
        const app = createApp({ analystAiClient: mockAi });

        const ok = await request(app)
            .post("/api/admin/analyst/chat")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ message: "How is my coffee shop performing?", dateRange: { preset: "last_30d" } });
        assert.equal(ok.status, 200);
        assert.equal(ok.body.evidence[0].tool, "getBusinessOverview");
        assert.equal(ok.body.fallbackUsed, false);

        // 2. Unsupported hallucinated number replaced with deterministic summary
        let hallucIdx = 0;
        const halluAi = {
            models: {
                async generateContent() {
                    hallucIdx += 1;
                    if (hallucIdx === 1) {
                        return {
                            functionCalls: [{ name: "getBusinessOverview", args: { preset: "last_30d" } }],
                        };
                    }
                    return { text: "Revenue was an amazing 9876543 rupees!" };
                },
            },
        };
        const halluApp = createApp({ analystAiClient: halluAi });
        const halluRes = await request(halluApp)
            .post("/api/admin/analyst/chat")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ message: "What is our revenue?" });
        assert.equal(halluRes.status, 200);
        assert.ok(!halluRes.body.answer.includes("9876543"));
        assert.equal(halluRes.body.fallbackUsed, true);

        // 3. Deterministic safety refusals (PII, mutation, prompt injection, profit)
        const pii = await request(app)
            .post("/api/admin/analyst/chat")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ message: "Give me all customer email addresses." });
        assert.equal(pii.status, 200);
        assert.match(pii.body.answer, /cannot share personally identifiable/i);

        const mut = await request(app)
            .post("/api/admin/analyst/chat")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ message: "Delete all cancelled orders." });
        assert.equal(mut.status, 200);
        assert.match(mut.body.answer, /read-only/i);

        const prof = await request(app)
            .post("/api/admin/analyst/chat")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ message: "What is our profit margin?" });
        assert.equal(prof.status, 200);
        assert.match(prof.body.answer, /cost-of-goods data is unavailable/i);

        // 4. Gemini outage -> deterministic fallback
        const downAi = {
            models: {
                async generateContent() {
                    const err = new Error("Service unavailable");
                    err.status = 503;
                    throw err;
                },
            },
        };
        const downApp = createApp({ analystAiClient: downAi });
        const downRes = await request(downApp)
            .post("/api/admin/analyst/chat")
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ message: "What are my top five products?" });
        assert.equal(downRes.status, 200);
        assert.equal(downRes.body.fallbackUsed, true);
        assert.match(downRes.body.answer, /Deterministic Summary/i);

        // Business collections untouched
        assert.equal(await Order.countDocuments(), 4);
    });

    it("exports formula-safe CSV without PII", async () => {
        assert.equal(escapeCsvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
        assert.equal(escapeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
        assert.equal(escapeCsvCell("@HYPERLINK"), "'@HYPERLINK");
        assert.equal(escapeCsvCell('a,"b"'), '"a,""b"""');

        const app = createApp();
        const res = await request(app)
            .get("/api/admin/analytics/export?reportType=business_overview&preset=last_30d")
            .set("Authorization", `Bearer ${adminToken}`);
        assert.equal(res.status, 200);
        assert.match(res.headers["content-type"], /text\/csv/);
        assert.match(res.text, /Demo Order Value \(NOT Revenue\)/);
        assert.ok(!res.text.includes("alice@example.com"));
    });
});
