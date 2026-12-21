const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const { connectDB, disconnectDB } = require("../config/db");
const { createApp } = require("../app");
const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const CustomerPreference = require("../models/CustomerPreference");
const { runProductMigration } = require("../scripts/migrateProducts");
const { getRecommendations } = require("../services/recommendationService");

const TEST_JWT_SECRET = "phase4-test-jwt-secret-key-at-least-32-chars";

let replSet;
let app;

before(async () => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.GEMINI_API_KEY = "mock-key";

    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await connectDB(replSet.getUri());

    app = createApp({
        logLevel: "silent",
        rateLimit: { windowMs: 60000, globalMax: 1000, authWindowMs: 60000, authMax: 200, chatWindowMs: 60000, chatMax: 200 },
    });
});

after(async () => {
    await disconnectDB();
    if (replSet) await replSet.stop();
});

beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}),
        Product.deleteMany({}),
        Order.deleteMany({}),
        CustomerPreference.deleteMany({}),
    ]);
    await runProductMigration({ dryRun: false, initialDemoStock: 20, initialMerchantStock: 5 });
    // Legacy iPhone record MUST never appear in recommendations
    await Product.create({
        name: "iPhone 15",
        description: "Legacy record",
        category: "Electronics",
        priceInMinorUnits: 7999900,
        image: "/images/espresso.jpg",
        stock: 20,
        demoStock: 20,
    });
});

async function registerAndLogin(email) {
    await request(app).post("/api/auth/register").send({
        name: email.split("@")[0],
        email,
        password: "password123",
    });
    const res = await request(app).post("/api/auth/login").send({ email, password: "password123" });
    return { token: res.body.token, user: res.body.user };
}

describe("Phase 4: Customer Preferences API & Privacy", () => {
    it("returns safe defaults without fabricating preferences and requires auth", async () => {
        const unauth = await request(app).get("/api/preferences");
        assert.equal(unauth.status, 401);

        const alice = await registerAndLogin("alice@example.com");
        const res = await request(app)
            .get("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`);

        assert.equal(res.status, 200);
        assert.equal(res.body.hasSavedPreferences, false);
        assert.equal(res.body.orderHistoryConsent, false);
        assert.equal(res.body.behavioralConsent, false);
        assert.deepEqual(res.body.preferredCategories, []);
        assert.match(res.headers["cache-control"] || "", /private,\s*no-store/i);
    });

    it("creates, updates, isolates across users, validates budget, and resets without deleting user/orders", async () => {
        const alice = await registerAndLogin("alice@example.com");
        const bob = await registerAndLogin("bob@example.com");

        // Invalid budget (min > max)
        const badBudget = await request(app)
            .put("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ minBudget: 500, maxBudget: 200 });
        assert.equal(badBudget.status, 400);

        const saved = await request(app)
            .put("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({
                personalizationEnabled: true,
                orderHistoryConsent: true,
                preferredCategories: ["Cold Beverages"],
                preferredTemperatures: ["cold"],
                preferredFlavors: ["earthy"],
                minBudget: 300,
                maxBudget: 500,
                favoriteProductCodes: ["iced-matcha"],
            });
        assert.equal(saved.status, 200);
        assert.equal(saved.body.preferences.maxBudgetInMinorUnits, 50000);
        assert.deepEqual(saved.body.preferences.favoriteProductCodes, ["iced-matcha"]);

        // Cross-user isolation: Bob still sees defaults
        const bobPrefs = await request(app)
            .get("/api/preferences")
            .set("Authorization", `Bearer ${bob.token}`);
        assert.equal(bobPrefs.body.hasSavedPreferences, false);

        // Place a demo order for Alice, then reset preferences — order & user MUST remain
        await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ items: [{ id: "espresso", quantity: 1 }] });

        const resetRes = await request(app)
            .delete("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(resetRes.status, 200);
        assert.equal(resetRes.body.preferences.hasSavedPreferences, false);
        assert.equal(await User.countDocuments({ email: "alice@example.com" }), 1);
        assert.equal(await Order.countDocuments({ userId: alice.user.id }), 1);
    });
});

describe("Phase 4: Deterministic Recommendation Engine & API", () => {
    it("supports cold-start recommendations for guests and rejects invalid JWT with 401", async () => {
        const guest = await request(app).get("/api/recommendations?limit=4");
        assert.equal(guest.status, 200);
        assert.equal(guest.body.isPersonalized, false);
        assert.equal(guest.body.heading, "Explore Our Menu");
        assert.equal(guest.body.items.length, 4);
        assert.ok(!guest.body.items.some((p) => /iphone/i.test(p.name)));

        const invalid = await request(app)
            .get("/api/recommendations")
            .set("Authorization", "Bearer bad-jwt");
        assert.equal(invalid.status, 401);
    });

    it("enforces strict (<) vs inclusive (<=) budget boundaries and excludes unavailable/archived items", async () => {
        await Product.updateOne({ productCode: "espresso" }, { $set: { demoStock: 0 } });
        await Product.updateOne({ productCode: "drip-coffee" }, { $set: { status: "archived" } });

        const strictRes = await request(app).get("/api/recommendations?budget=300&budgetExclusive=true&limit=10");
        assert.equal(strictRes.status, 200);
        assert.equal(strictRes.body.items.length, 0); // Americano (300) excluded, Espresso OOS, Drip archived

        const inclusiveRes = await request(app).get("/api/recommendations?budget=300&budgetExclusive=false&limit=10");
        assert.equal(inclusiveRes.status, 200);
        assert.equal(inclusiveRes.body.items.length, 1);
        assert.equal(inclusiveRes.body.items[0].productCode, "americano");
    });

    it("ranks favorites & consented order history first, respects opt-out and per-request useHistory=false", async () => {
        const alice = await registerAndLogin("alice@example.com");

        // Place 2 demo orders for cold-brew
        await request(app).post("/api/orders").set("Authorization", `Bearer ${alice.token}`).send({ items: [{ id: "cold-brew", quantity: 3 }] });

        // Without orderHistoryConsent, history must NOT be used
        await request(app)
            .put("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({
                personalizationEnabled: true,
                orderHistoryConsent: false,
                favoriteProductCodes: ["iced-matcha"],
            });

        const noConsent = await request(app)
            .get("/api/recommendations?limit=4")
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(noConsent.status, 200);
        assert.equal(noConsent.body.isPersonalized, true);
        assert.equal(noConsent.body.usedOrderHistory, false);
        assert.equal(noConsent.body.items[0].productCode, "iced-matcha");
        assert.equal(noConsent.body.reorderCandidates.length, 0);
        assert.match(noConsent.headers["cache-control"] || "", /private,\s*no-store/i);

        // Enable orderHistoryConsent => history active & reorderCandidates populated
        await request(app)
            .put("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ orderHistoryConsent: true });

        const withConsent = await request(app)
            .get("/api/recommendations?limit=4")
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(withConsent.body.usedOrderHistory, true);
        assert.ok(withConsent.body.reorderCandidates.some((p) => p.productCode === "cold-brew"));

        // Per-request opt-out (useHistory=false)
        const optOutTurn = await request(app)
            .get("/api/recommendations?useHistory=false&limit=4")
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(optOutTurn.body.usedOrderHistory, false);

        // Global personalization opt-out
        await request(app)
            .put("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ personalizationEnabled: false });

        const disabled = await request(app)
            .get("/api/recommendations?limit=4")
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(disabled.body.isPersonalized, false);
        assert.equal(disabled.body.heading, "Explore Our Menu");
    });

    it("produces deterministic rankings across repeated synthetic evaluations", async () => {
        const r1 = await getRecommendations({ mood: "tired", budget: 350, limit: 4, hour: 9 });
        const r2 = await getRecommendations({ mood: "tired", budget: 350, limit: 4, hour: 9 });

        assert.deepEqual(
            r1.items.map((p) => p.productCode),
            r2.items.map((p) => p.productCode)
        );
        assert.ok(r1.items.every((p) => p.price <= 350));
        assert.ok(r1.items.every((p) => p.available === true));
        assert.ok(r1.items.every((p) => p.allergens === "unknown"));
    });

    it("returns private, no-store cache header even for guest recommendation responses", async () => {
        const res = await request(app).get("/api/recommendations?limit=3");
        assert.equal(res.status, 200);
        assert.match(res.headers["cache-control"] || "", /private,\s*no-store/i);
    });

    it("allows more than 2 products when customer explicitly requests a single category", async () => {
        const res = await request(app).get("/api/recommendations?category=Hot%20Coffee&limit=5");
        assert.equal(res.status, 200);
        assert.equal(res.body.items.length, 5);
        assert.ok(res.body.items.every((p) => p.category === "Hot Coffee"));
    });

    it("excludes cancelled orders from insights and enforces server-side per-request history opt-out", async () => {
        const alice = await registerAndLogin("alice@example.com");
        await request(app)
            .put("/api/preferences")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ personalizationEnabled: true, orderHistoryConsent: true });

        const orderRes = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ items: [{ id: "cold-brew", quantity: 2 }] });

        await Order.updateOne({ _id: orderRes.body.order._id }, { $set: { status: "cancelled" } });

        const rec = await getRecommendations({ userId: alice.user.id, limit: 4 });
        assert.equal(rec.reorderCandidates.length, 0);

        // Verify toolExecutor forces useHistory=false when user says "don't use my previous orders"
        const { executeToolCall } = require("../ai/toolExecutor");
        const { createAgentState } = require("../ai/agentState");
        const { getAgentConfig } = require("../ai/agentConfig");
        const config = getAgentConfig({ logLevel: "silent" });
        const state = createAgentState({
            user: alice.user,
            messages: [{ role: "user", content: "Recommend a drink, but don't use my previous orders." }],
            config,
        });
        const toolResult = await executeToolCall({
            toolName: "recommendDrink",
            rawArgs: { useHistory: true, limit: 3 },
            state,
            config,
        });
        assert.equal(toolResult.ok, true);
        assert.equal(toolResult.usedOrderHistory, false);

        // Verify model CANNOT bypass opt-out by independently calling getOrderHistory or getOrderStatus
        const bypassResult = await executeToolCall({
            toolName: "getOrderHistory",
            rawArgs: { limit: 5 },
            state,
            config,
        });
        assert.equal(bypassResult.ok, false);
        assert.equal(bypassResult.code, "HISTORY_OPTED_OUT");
        assert.equal(bypassResult.orders, undefined);

        const statusBypassResult = await executeToolCall({
            toolName: "getOrderStatus",
            rawArgs: { orderIdentifier: String(orderRes.body.order._id) },
            state,
            config,
        });
        assert.equal(statusBypassResult.ok, false);
        assert.equal(statusBypassResult.code, "HISTORY_OPTED_OUT");
        assert.equal(statusBypassResult.order, undefined);

        // Legitimate explicit order-history request STILL works outside opt-out
        const legitState = createAgentState({
            user: alice.user,
            messages: [{ role: "user", content: "Show my previous orders." }],
            config,
        });
        const legitResult = await executeToolCall({
            toolName: "getOrderHistory",
            rawArgs: { limit: 5 },
            state: legitState,
            config,
        });
        assert.equal(legitResult.ok, true);
        assert.equal(legitResult.orders.length, 1);
    });

    it("fills requested limit via diversity fallback when top categories exceed 2 items", async () => {
        const res = await getRecommendations({ limit: 8 });
        assert.equal(res.items.length, 8);
    });
});
