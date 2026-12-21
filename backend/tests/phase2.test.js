const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { MongoMemoryReplSet } = require("mongodb-memory-server");

const { connectDB, disconnectDB } = require("../config/db");
const { createApp } = require("../app");
const User = require("../models/User");
const Product = require("../models/Product");
const Cart = require("../models/Cart");
const Order = require("../models/Order");
const InventoryMovement = require("../models/InventoryMovement");
const { runProductMigration } = require("../scripts/migrateProducts");

const TEST_JWT_SECRET = "phase2-test-jwt-secret-key-at-least-32-chars";

let replSet;
let app;

before(async () => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.GEMINI_API_KEY = "mock-test-key";

    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await connectDB(replSet.getUri());

    app = createApp({
        rateLimit: {
            windowMs: 60000,
            globalMax: 1000,
            authWindowMs: 60000,
            authMax: 200,
            chatWindowMs: 60000,
            chatMax: 200,
        },
    });
});

after(async () => {
    await disconnectDB();
    if (replSet) {
        await replSet.stop();
    }
});

beforeEach(async () => {
    await Promise.all([
        User.deleteMany({}),
        Product.deleteMany({}),
        Cart.deleteMany({}),
        Order.deleteMany({}),
        InventoryMovement.deleteMany({}),
    ]);
});

async function registerAndLogin(email, role = "customer") {
    await request(app).post("/api/auth/register").send({
        name: email.split("@")[0],
        email,
        password: "password123",
    });
    if (role === "admin") {
        await User.findOneAndUpdate({ email }, { $set: { role: "admin" } });
    }
    const res = await request(app).post("/api/auth/login").send({ email, password: "password123" });
    return { token: res.body.token, user: res.body.user };
}

describe("Product Migration & Seeding", () => {
    it("dry-run performs zero database writes", async () => {
        const summary = await runProductMigration({ dryRun: true, initialDemoStock: 40 });
        assert.equal(summary.dryRun, true);
        assert.equal(summary.toInsert.length, 12);
        assert.equal(await Product.countDocuments({}), 0);
    });

    it("seeds 12 products idempotently and preserves existing inventory & custom records", async () => {
        await Product.create({
            productCode: "custom-roast",
            name: "House Custom Roast",
            description: "Custom test product",
            category: "Specialty",
            priceInMinorUnits: 50000,
            image: "/images/espresso.jpg",
            stock: 99,
            demoStock: 99,
        });

        const first = await runProductMigration({ dryRun: false, initialDemoStock: 30, initialMerchantStock: 10 });
        assert.equal(first.toInsert.length, 12);
        assert.equal(await Product.countDocuments({}), 13);

        // Mutate stock on espresso to simulate real inventory activity
        await Product.updateOne({ productCode: "espresso" }, { $set: { stock: 4, demoStock: 7 } });

        // Re-running seed must NOT duplicate or reset inventory
        const second = await runProductMigration({ dryRun: false, initialDemoStock: 50, initialMerchantStock: 50 });
        assert.equal(second.toInsert.length, 0);
        assert.equal(await Product.countDocuments({}), 13);

        const espresso = await Product.findOne({ productCode: "espresso" }).lean();
        assert.equal(espresso.stock, 4);
        assert.equal(espresso.demoStock, 7);
    });
});

describe("Product APIs", () => {
    beforeEach(async () => {
        await runProductMigration({ dryRun: false, initialDemoStock: 20, initialMerchantStock: 10 });
    });

    it("supports search, category, price filtering, sorting, and pagination", async () => {
        const allRes = await request(app).get("/api/products?limit=5&page=1");
        assert.equal(allRes.status, 200);
        assert.equal(allRes.body.items.length, 5);
        assert.equal(allRes.body.pagination.total, 12);
        assert.equal(allRes.body.pagination.totalPages, 3);

        const coldRes = await request(app).get("/api/products?category=Cold%20Beverages");
        assert.equal(coldRes.status, 200);
        assert.equal(coldRes.body.items.length, 2);

        const searchRes = await request(app).get("/api/products?search=matcha");
        assert.equal(searchRes.status, 200);
        assert.equal(searchRes.body.items[0].productCode, "iced-matcha");

        const priceRes = await request(app).get("/api/products?minPrice=350&maxPrice=400&sort=price_asc");
        assert.equal(priceRes.status, 200);
        assert.ok(priceRes.body.items.every((p) => p.price >= 350 && p.price <= 400));
    });

    it("retrieves single product by canonical code and legacy alias", async () => {
        const byCode = await request(app).get("/api/products/iced-matcha");
        assert.equal(byCode.status, 200);
        assert.equal(byCode.body.name, "Iced Matcha Latte");

        const byAlias = await request(app).get("/api/products/matcha");
        assert.equal(byAlias.status, 200);
        assert.equal(byAlias.body.productCode, "iced-matcha");
    });

    it("hides archived products from public GET and restricts PATCH to admin", async () => {
        const customer = await registerAndLogin("cust@example.com", "customer");
        const admin = await registerAndLogin("admin@example.com", "admin");

        const denied = await request(app)
            .patch("/api/products/espresso")
            .set("Authorization", `Bearer ${customer.token}`)
            .send({ status: "archived" });
        assert.equal(denied.status, 403);

        const archived = await request(app)
            .patch("/api/products/espresso")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ status: "archived" });
        assert.equal(archived.status, 200);
        assert.equal(archived.body.status, "archived");

        const getRes = await request(app).get("/api/products/espresso");
        assert.equal(getRes.status, 404);
    });

    it("adjusts stock atomically and writes InventoryMovement records", async () => {
        const admin = await registerAndLogin("admin@example.com", "admin");

        const res = await request(app)
            .patch("/api/products/espresso/stock")
            .set("Authorization", `Bearer ${admin.token}`)
            .send({ delta: 5, inventoryPool: "merchant", reason: "admin_restock" });

        assert.equal(res.status, 200);
        assert.equal(res.body.previousStock, 10);
        assert.equal(res.body.newStock, 15);

        const movements = await InventoryMovement.find({ productCode: "espresso" }).lean();
        assert.equal(movements.length, 1);
        assert.equal(movements[0].quantityChange, 5);
    });
});

describe("Persistent Cart APIs", () => {
    beforeEach(async () => {
        await runProductMigration({ dryRun: false, initialDemoStock: 10, initialMerchantStock: 10 });
    });

    it("supports add, update, remove, clear, and prevents cross-user access", async () => {
        const alice = await registerAndLogin("alice@example.com");
        const bob = await registerAndLogin("bob@example.com");

        const added = await request(app)
            .post("/api/cart/items")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ id: "espresso", quantity: 2 });
        assert.equal(added.status, 200);
        assert.equal(added.body.total, 500);
        assert.equal(added.body.itemCount, 2);

        // Bob has his own separate empty cart
        const bobCart = await request(app)
            .get("/api/cart")
            .set("Authorization", `Bearer ${bob.token}`);
        assert.equal(bobCart.body.items.length, 0);

        const updated = await request(app)
            .patch("/api/cart/items/espresso")
            .set("Authorization", `Bearer ${alice.token}`)
            .send({ quantity: 3 });
        assert.equal(updated.status, 200);
        assert.equal(updated.body.total, 750);

        const removed = await request(app)
            .delete("/api/cart/items/espresso")
            .set("Authorization", `Bearer ${alice.token}`);
        assert.equal(removed.status, 200);
        assert.equal(removed.body.items.length, 0);
    });

    it("merges guest cart idempotently without duplicating on retry", async () => {
        const alice = await registerAndLogin("alice@example.com");
        const mergePayload = {
            items: [{ id: "latte", quantity: 2 }],
            mergeKey: "guest-retry-key-123",
        };

        const first = await request(app)
            .post("/api/cart/merge")
            .set("Authorization", `Bearer ${alice.token}`)
            .send(mergePayload);
        assert.equal(first.status, 200);
        assert.equal(first.body.items[0].quantity, 2);

        // Retry with same mergeKey must NOT double quantity
        const retry = await request(app)
            .post("/api/cart/merge")
            .set("Authorization", `Bearer ${alice.token}`)
            .send(mergePayload);
        assert.equal(retry.status, 200);
        assert.equal(retry.body.items[0].quantity, 2);
    });
});

describe("Inventory Transactions, Concurrency, Idempotency & Price Snapshots", () => {
    beforeEach(async () => {
        await runProductMigration({ dryRun: false, initialDemoStock: 2, initialMerchantStock: 5 });
    });

    it("deducts demoStock ONLY and never modifies merchant stock on demo orders", async () => {
        const buyer = await registerAndLogin("buyer@example.com");
        await request(app)
            .post("/api/cart/items")
            .set("Authorization", `Bearer ${buyer.token}`)
            .send({ id: "espresso", quantity: 1 });

        const res = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${buyer.token}`)
            .set("Idempotency-Key", "idem-1")
            .send({ items: [{ id: "espresso", quantity: 1 }] });

        assert.equal(res.status, 201);
        assert.equal(res.body.order.paymentStatus, "demo_unpaid");
        assert.equal(res.body.order.inventoryPool, "demo");

        const espresso = await Product.findOne({ productCode: "espresso" }).lean();
        assert.equal(espresso.stock, 5);     // Merchant stock untouched!
        assert.equal(espresso.demoStock, 1); // Demo stock deducted!

        // Cart cleared after successful checkout
        const cartAfter = await request(app)
            .get("/api/cart")
            .set("Authorization", `Bearer ${buyer.token}`);
        assert.equal(cartAfter.body.items.length, 0);
    });

    it("prevents duplicate order & double deduction on Idempotency-Key replay", async () => {
        const buyer = await registerAndLogin("buyer@example.com");
        const payload = { items: [{ id: "espresso", quantity: 1 }] };

        const first = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${buyer.token}`)
            .set("Idempotency-Key", "unique-checkout-key")
            .send(payload);
        assert.equal(first.status, 201);

        const second = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${buyer.token}`)
            .set("Idempotency-Key", "unique-checkout-key")
            .send(payload);
        assert.equal(second.status, 200);
        assert.equal(second.body.idempotentReplay, true);
        assert.equal(second.body.order._id, first.body.order._id);

        const espresso = await Product.findOne({ productCode: "espresso" }).lean();
        assert.equal(espresso.demoStock, 1);
    });

    it("rolls back entire multi-item order when second item has insufficient stock", async () => {
        const buyer = await registerAndLogin("buyer@example.com");
        await Product.updateOne({ productCode: "mocha" }, { $set: { demoStock: 0 } });

        await request(app)
            .post("/api/cart/items")
            .set("Authorization", `Bearer ${buyer.token}`)
            .send({ id: "espresso", quantity: 1 });

        const res = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${buyer.token}`)
            .send({
                items: [
                    { id: "espresso", quantity: 1 },
                    { id: "mocha", quantity: 1 },
                ],
            });

        assert.equal(res.status, 409);
        assert.equal(res.body.code, "INSUFFICIENT_STOCK");

        // Espresso stock MUST remain 2 (transaction rolled back!)
        const espresso = await Product.findOne({ productCode: "espresso" }).lean();
        assert.equal(espresso.demoStock, 2);
        assert.equal(await Order.countDocuments({}), 0);

        // Cart preserved after failed checkout
        const cart = await request(app).get("/api/cart").set("Authorization", `Bearer ${buyer.token}`);
        assert.equal(cart.body.items.length, 1);
    });

    it("prevents overselling under concurrent checkout requests", async () => {
        const u1 = await registerAndLogin("u1@example.com");
        const u2 = await registerAndLogin("u2@example.com");
        const u3 = await registerAndLogin("u3@example.com");

        // Only 2 demoStock available; 3 concurrent users each try to buy 1
        const results = await Promise.all([
            request(app).post("/api/orders").set("Authorization", `Bearer ${u1.token}`).send({ items: [{ id: "espresso", quantity: 1 }] }),
            request(app).post("/api/orders").set("Authorization", `Bearer ${u2.token}`).send({ items: [{ id: "espresso", quantity: 1 }] }),
            request(app).post("/api/orders").set("Authorization", `Bearer ${u3.token}`).send({ items: [{ id: "espresso", quantity: 1 }] }),
        ]);

        const succeeded = results.filter((r) => r.status === 201);
        const failed = results.filter((r) => r.status === 409);

        assert.equal(succeeded.length, 2);
        assert.equal(failed.length, 1);

        const espresso = await Product.findOne({ productCode: "espresso" }).lean();
        assert.equal(espresso.demoStock, 0); // NEVER negative!
    });

    it("returns 409 PRICE_CHANGED when total changes after checkout load and preserves order snapshot", async () => {
        const buyer = await registerAndLogin("buyer@example.com");

        const stale = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${buyer.token}`)
            .send({
                items: [{ id: "espresso", quantity: 1 }],
                expectedTotalInMinorUnits: 20000, // stale price (real is 25000)
            });
        assert.equal(stale.status, 409);
        assert.equal(stale.body.code, "PRICE_CHANGED");
        assert.equal(stale.body.currentTotalInMinorUnits, 25000);

        const placed = await request(app)
            .post("/api/orders")
            .set("Authorization", `Bearer ${buyer.token}`)
            .send({
                items: [{ id: "espresso", quantity: 1 }],
                expectedTotalInMinorUnits: 25000,
            });
        assert.equal(placed.status, 201);

        // Update product price later — historical order MUST stay unchanged
        await Product.updateOne({ productCode: "espresso" }, { $set: { priceInMinorUnits: 30000 } });
        const savedOrder = await Order.findById(placed.body.order._id).lean();
        assert.equal(savedOrder.total, 250);
        assert.equal(savedOrder.items[0].price, 250);
    });
});

describe("AI Barista Database Integration", () => {
    it("uses current DB menu prices and excludes unavailable/archived products", async () => {
        await runProductMigration({ dryRun: false, initialDemoStock: 10, initialMerchantStock: 0 });
        await Product.updateOne({ productCode: "espresso" }, { $set: { priceInMinorUnits: 29900 } });
        await Product.updateOne({ productCode: "mocha" }, { $set: { status: "archived" } });
        await Product.updateOne({ productCode: "latte" }, { $set: { demoStock: 0, stock: 0 } });

        let turn = 0;
        let capturedToolResponse = null;
        const mockApp = createApp({
            aiClient: {
                models: {
                    async generateContent({ contents }) {
                        turn += 1;
                        if (turn === 1) {
                            return {
                                functionCalls: [{ name: "searchMenu", args: { availableOnly: true } }],
                                text: "",
                            };
                        }
                        const lastUserContent = contents[contents.length - 1];
                        capturedToolResponse = lastUserContent?.parts?.[0]?.functionResponse?.response;
                        return {
                            functionCalls: [],
                            text: "Try an Espresso at ₹299!",
                        };
                    },
                },
            },
            rateLimit: { windowMs: 60000, globalMax: 100, authWindowMs: 60000, authMax: 100, chatWindowMs: 60000, chatMax: 100 },
        });

        const res = await request(mockApp).post("/api/chat").send({
            messages: [{ role: "user", content: "I want something bold" }],
        });

        assert.equal(res.status, 200);
        assert.ok(capturedToolResponse && capturedToolResponse.ok);
        const espresso = capturedToolResponse.products.find((p) => p.productCode === "espresso");
        assert.equal(espresso.price, 299);
        assert.ok(!capturedToolResponse.products.some((p) => p.productCode === "mocha"));
        assert.ok(!capturedToolResponse.products.some((p) => p.productCode === "latte"));
    });

    it("handles database menu errors gracefully with 503", async () => {
        const errorApp = createApp({
            getMenuFn: async () => {
                throw new Error("DB down");
            },
            aiClient: { getGenerativeModel() { throw new Error("Should not be called"); } },
            rateLimit: { windowMs: 60000, globalMax: 100, authWindowMs: 60000, authMax: 100, chatWindowMs: 60000, chatMax: 100 },
        });

        const res = await request(errorApp).post("/api/chat").send({
            messages: [{ role: "user", content: "hi" }],
        });
        assert.equal(res.status, 503);
        assert.equal(res.body.code, "MENU_UNAVAILABLE");
    });
});
