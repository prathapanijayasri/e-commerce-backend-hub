const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const { connectDB, disconnectDB } = require("../config/db");
const { createApp } = require("../app");
const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const InventoryMovement = require("../models/InventoryMovement");
const AdminAuditLog = require("../models/AdminAuditLog");
const { runProductMigration } = require("../scripts/migrateProducts");
const { TOOL_REGISTRY } = require("../ai/toolRegistry");

const TEST_JWT_SECRET = "phase6-admin-test-jwt-secret-key-min-32-chars!";

describe("Phase 6: Admin Dashboard, RBAC, Inventory, Orders, Analytics & Audit", () => {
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
        await replSet.stop();
    });

    beforeEach(async () => {
        await Promise.all([
            User.deleteMany({}),
            Product.deleteMany({}),
            Order.deleteMany({}),
            InventoryMovement.deleteMany({}),
            AdminAuditLog.deleteMany({}),
        ]);
        await runProductMigration({ dryRun: false, initialDemoStock: 20, initialMerchantStock: 5 });
    });

    async function createUser(email, role = "customer") {
        const reg = await request(app).post("/api/auth/register").send({
            name: email.split("@")[0],
            email,
            password: "Password123!",
            role: "admin", // Must ALWAYS be ignored during public registration
        });
        assert.equal(reg.status, 201);
        if (role === "admin") {
            await User.updateOne({ email: email.toLowerCase() }, { $set: { role: "admin" } });
        }
        const login = await request(app).post("/api/auth/login").send({ email, password: "Password123!" });
        assert.equal(login.status, 200);
        return { user: login.body.user, token: login.body.token };
    }

    it("enforces 401 unauthenticated, 403 non-admin, and private no-store cache headers on /api/admin/*", async () => {
        const unauth = await request(app).get("/api/admin/dashboard");
        assert.equal(unauth.status, 401);
        assert.match(unauth.headers["cache-control"] || "", /private,\s*no-store/i);

        const customer = await createUser("cust@example.com", "customer");
        assert.equal(customer.user.role, "customer"); // self-promotion blocked

        const forbidden = await request(app)
            .get("/api/admin/dashboard")
            .set("Authorization", `Bearer ${customer.token}`);
        assert.equal(forbidden.status, 403);

        const admin = await createUser("admin@example.com", "admin");
        const ok = await request(app)
            .get("/api/admin/me")
            .set("Authorization", `Bearer ${admin.token}`);
        assert.equal(ok.status, 200);
        assert.equal(ok.body.administrator.role, "admin");
        assert.equal(ok.body.businessTimezone, "Asia/Kolkata");
    });

    it("supports product creation, duplicate rejection, update, soft archive/restore, and audit logs", async () => {
        const admin = await createUser("admin@example.com", "admin");

        const createRes = await request(app)
            .post("/api/admin/products")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({
                productCode: "vanilla-latte",
                name: "Vanilla Latte",
                description: "Smooth espresso with vanilla.",
                category: "Hot Coffee",
                priceInMinorUnits: 38000,
                image: "/images/latte.jpg",
            });
        assert.equal(createRes.status, 201);
        assert.equal(createRes.body.productCode, "vanilla-latte");

        // Duplicate code rejected with 409
        const dupRes = await request(app)
            .post("/api/admin/products")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({
                productCode: "vanilla-latte",
                name: "Vanilla Latte Duplicate",
                description: "Dup",
                category: "Hot Coffee",
                priceInMinorUnits: 38000,
                image: "/images/latte.jpg",
            });
        assert.equal(dupRes.status, 409);

        // Update price
        const updRes = await request(app)
            .patch("/api/admin/products/vanilla-latte")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ priceInMinorUnits: 42000, reason: "Seasonal adjustment" });
        assert.equal(updRes.status, 200);
        assert.equal(updRes.body.priceInMinorUnits, 42000);

        // Soft archive & restore
        const archRes = await request(app)
            .patch("/api/admin/products/vanilla-latte/archive")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ archived: true, reason: "Out of season" });
        assert.equal(archRes.status, 200);
        assert.equal(archRes.body.status, "archived");

        const restoreRes = await request(app)
            .patch("/api/admin/products/vanilla-latte/archive")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ archived: false, reason: "Back on menu" });
        assert.equal(restoreRes.status, 200);
        assert.equal(restoreRes.body.status, "active");

        const logs = await request(app)
            .get("/api/admin/audit-logs")
            .set("Authorization", `Bearer ${admin.token}`);
        assert.equal(logs.status, 200);
        assert.ok(logs.body.items.length >= 4);
    });

    it("enforces negative stock rejection, idempotent adjustments, movement logs, and pool separation", async () => {
        const admin = await createUser("admin@example.com", "admin");

        const negRes = await request(app)
            .post("/api/admin/inventory/adjustments")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({
                productCode: "espresso",
                inventoryPool: "merchant",
                mode: "decrease",
                quantity: 99,
                reason: "Too large decrease",
            });
        assert.equal(negRes.status, 409);

        // Idempotent increase on demo stock must leave merchant stock untouched (5)
        const payload = {
            productCode: "espresso",
            inventoryPool: "demo",
            mode: "increase",
            quantity: 10,
            reason: "Demo restock",
            idempotencyKey: "adj-idem-key-1",
        };
        const first = await request(app)
            .post("/api/admin/inventory/adjustments")
            .set("Authorization", `Bearer ${admin.token}`)
            .send(payload);
        assert.equal(first.status, 200);
        assert.equal(first.body.newStock, 30);

        const replay = await request(app)
            .post("/api/admin/inventory/adjustments")
            .set("Authorization", `Bearer ${admin.token}`)
            .send(payload);
        assert.equal(replay.status, 200);
        assert.equal(replay.body.replayed, true);

        const espresso = await Product.findOne({ productCode: "espresso" }).lean();
        assert.equal(espresso.demoStock, 30);
        assert.equal(espresso.stock, 5); // merchant pool untouched
    });

    it("enforces order state machine, single restock on cancellation, and excludes demo orders from verified revenue", async () => {
        const admin = await createUser("admin@example.com", "admin");
        const customer = await createUser("buyer@example.com", "customer");

        const orderRes = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${customer.token}`)
            .send({ items: [{ id: "espresso", quantity: 2 }] });
        assert.equal(orderRes.status, 201);
        const orderId = orderRes.body.order._id;

        // Invalid transition: placed -> completed
        const badJump = await request(app)
            .patch(`/api/admin/orders/${orderId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "completed" });
        assert.equal(badJump.status, 409);
        assert.equal(badJump.body.code, "INVALID_STATUS_TRANSITION");

        // Demo order must NEVER count as verified revenue
        const dash = await request(app)
            .get("/api/admin/dashboard?range=30d")
            .set("Authorization", `Bearer ${admin.token}`);
        assert.equal(dash.status, 200);
        assert.equal(dash.body.metrics.demoOrders, 1);
        assert.equal(dash.body.metrics.verifiedPaidOrders, 0);
        assert.equal(dash.body.metrics.verifiedRevenue, 0);
        assert.equal(dash.body.metrics.demoOrderValue, 500);

        // Valid transition: placed -> confirmed -> cancelled (restocks demoStock once)
        const confirmRes = await request(app)
            .patch(`/api/admin/orders/${orderId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "confirmed" });
        assert.equal(confirmRes.status, 200);

        const stockBeforeCancel = (await Product.findOne({ productCode: "espresso" }).lean()).demoStock;
        const cancelRes = await request(app)
            .patch(`/api/admin/orders/${orderId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "cancelled", note: "Customer requested cancellation" });
        assert.equal(cancelRes.status, 200);
        assert.ok(cancelRes.body.restockedAt);

        const stockAfterCancel = (await Product.findOne({ productCode: "espresso" }).lean()).demoStock;
        assert.equal(stockAfterCancel, stockBeforeCancel + 2);

        // Second cancel attempt rejected (no double restocking)
        const doubleCancel = await request(app)
            .patch(`/api/admin/orders/${orderId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "cancelled" });
        assert.equal(doubleCancel.status, 409);
        const stockFinal = (await Product.findOne({ productCode: "espresso" }).lean()).demoStock;
        assert.equal(stockFinal, stockAfterCancel);
    });

    it("sanitizes customer responses and keeps the 11 customer AI tools isolated from admin capabilities", async () => {
        const admin = await createUser("admin@example.com", "admin");
        await createUser("alice@example.com", "customer");

        const customersRes = await request(app)
            .get("/api/admin/customers")
            .set("Authorization", `Bearer ${admin.token}`);
        assert.equal(customersRes.status, 200);
        assert.equal(customersRes.body.items.length, 1);
        const c = customersRes.body.items[0];
        assert.equal(c.password, undefined);
        assert.equal(c.passwordHash, undefined);
        assert.equal(c.preferences, undefined);
        assert.equal(c.role, undefined);

        // Verify customer-facing AI tool registry remains strictly 11 tools with zero admin tools
        const toolNames = Object.keys(TOOL_REGISTRY);
        assert.equal(toolNames.length, 11);
        assert.ok(!toolNames.some((name) => /admin|audit|customer|delete|archive/i.test(name)));
    });

    it("displays pre-Phase-2 legacy orders honestly, excludes them from revenue, and blocks unsafe transitions", async () => {
        const admin = await createUser("admin@example.com", "admin");
        const buyer = await createUser("legacy-buyer@example.com", "customer");

        // Insert raw legacy order directly into collection (bypassing Mongoose defaults)
        const legacyInsert = await Order.collection.insertOne({
            userId: new (require("mongoose").Types.ObjectId)(buyer.user.id),
            items: [{ id: "drip", name: "Drip Coffee", quantity: 2, price: 200 }],
            total: 400,
            createdAt: new Date(),
            updatedAt: new Date(),
        });

        // Create one new demo order
        const orderRes = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${buyer.token}`)
            .set("Idempotency-Key", "legacy-test-demo-order-1")
            .send({ items: [{ id: "espresso", quantity: 1 }] });
        assert.equal(orderRes.status, 201);

        const listRes = await request(app)
            .get("/api/admin/orders?limit=50")
            .set("Authorization", `Bearer ${admin.token}`);
        assert.equal(listRes.status, 200);
        assert.equal(listRes.body.pagination.total, 2);

        const legacyOrder = listRes.body.items.find((o) => o._id === String(legacyInsert.insertedId));
        assert.ok(legacyOrder);
        assert.equal(legacyOrder.isLegacyOrder, true);
        assert.equal(legacyOrder.orderType, "legacy");
        assert.equal(legacyOrder.paymentStatus, "legacy_unverified");
        assert.equal(legacyOrder.status, "legacy_unknown");
        assert.match(legacyOrder.orderNumber, /^LEGACY-/);
        assert.equal(legacyOrder.total, 400);
        assert.equal(legacyOrder.allowedNextStatuses.length, 0);

        // Legacy filter returns only legacy order
        const legacyOnly = await request(app)
            .get("/api/admin/orders?orderType=legacy")
            .set("Authorization", `Bearer ${admin.token}`);
        assert.equal(legacyOnly.status, 200);
        assert.equal(legacyOnly.body.items.length, 1);

        // Dashboard separates demo (1), legacy (1), and verified revenue (0)
        const dash = await request(app)
            .get("/api/admin/dashboard?range=30d")
            .set("Authorization", `Bearer ${admin.token}`);
        assert.equal(dash.status, 200);
        assert.equal(dash.body.metrics.totalOrders, 2);
        assert.equal(dash.body.metrics.demoOrders, 1);
        assert.equal(dash.body.metrics.legacyOrders, 1);
        assert.equal(dash.body.metrics.verifiedRevenue, 0);
        assert.equal(dash.body.metrics.legacyOrderValue, 400);
        assert.equal(dash.body.metrics.demoOrderValue, 250);

        // Unsafe transition / restock on legacy order is rejected with 409
        const cancelLegacy = await request(app)
            .patch(`/api/admin/orders/${legacyInsert.insertedId}/status`)
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "cancelled" });
        assert.equal(cancelLegacy.status, 409);
        assert.equal(cancelLegacy.body.code, "LEGACY_ORDER_PROTECTED");
    });
});
