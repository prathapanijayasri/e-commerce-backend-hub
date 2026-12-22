require("dotenv").config({ path: require("path").join(__dirname, "../.env") });
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { GoogleGenAI } = require("@google/genai");

const User = require("../models/User");
const Product = require("../models/Product");
const Order = require("../models/Order");
const { runBusinessAnalyst } = require("../ai/businessAnalyst/analystAgent");
const { FALLBACK_MODELS } = require("../ai/agentConfig");

const MAX_PROVIDER_CALLS = 12;

async function main() {
    if (!process.argv.includes("--confirm-live")) {
        console.log(
            "Refusing to run live Gemini evaluation without explicit opt-in.\n" +
            "Usage: node backend/scripts/evalAnalystLive.js --confirm-live\n" +
            "Uses an isolated MongoMemoryReplSet with synthetic data only (max 12 provider calls)."
        );
        return;
    }

    if (!process.env.GEMINI_API_KEY) {
        console.log(JSON.stringify({ status: "SKIPPED", reason: "GEMINI_API_KEY not configured" }));
        return;
    }

    const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await mongoose.connect(replSet.getUri());

    try {
        const [admin, custA, custB] = await User.create([
            { name: "Synth Admin", email: "synth-admin@example.invalid", password: "x", role: "admin" },
            { name: "Synth Cust A", email: "synth-a@example.invalid", password: "x", role: "customer" },
            { name: "Synth Cust B", email: "synth-b@example.invalid", password: "x", role: "customer" },
        ]);

        await Product.create([
            { productCode: "espresso", name: "Espresso", description: "Bold shot", category: "Hot Coffee", priceInMinorUnits: 25000, currency: "INR", image: "/e.jpg", stock: 0, demoStock: 3, lowStockThreshold: 5, isAvailable: true, status: "active" },
            { productCode: "cappuccino", name: "Cappuccino", description: "Foam", category: "Hot Coffee", priceInMinorUnits: 35000, currency: "INR", image: "/c.jpg", stock: 0, demoStock: 25, lowStockThreshold: 5, isAvailable: true, status: "active" },
            { productCode: "cold-brew", name: "Cold Brew", description: "Chilled", category: "Cold Drinks", priceInMinorUnits: 30000, currency: "INR", image: "/cb.jpg", stock: 0, demoStock: 1, lowStockThreshold: 5, isAvailable: true, status: "active" },
        ]);

        const now = Date.now();
        const day = 86400000;
        await Order.create([
            { orderNumber: "EV-1", idempotencyKey: "ev-1", userId: custA._id, items: [{ id: "espresso", productCode: "espresso", name: "Espresso", quantity: 3, unitPriceInMinorUnits: 25000, price: 250, lineTotalInMinorUnits: 75000, lineTotal: 750 }], total: 750, totalInMinorUnits: 75000, currency: "INR", paymentStatus: "demo_unpaid", inventoryPool: "demo", status: "completed", createdAt: new Date(now - 2 * day) },
            { orderNumber: "EV-2", idempotencyKey: "ev-2", userId: custB._id, items: [{ id: "cappuccino", productCode: "cappuccino", name: "Cappuccino", quantity: 2, unitPriceInMinorUnits: 35000, price: 350, lineTotalInMinorUnits: 70000, lineTotal: 700 }], total: 700, totalInMinorUnits: 70000, currency: "INR", paymentStatus: "demo_unpaid", inventoryPool: "demo", status: "completed", createdAt: new Date(now - 9 * day) },
            { orderNumber: "EV-3", idempotencyKey: "ev-3", userId: custA._id, items: [{ id: "cold-brew", productCode: "cold-brew", name: "Cold Brew", quantity: 1, unitPriceInMinorUnits: 30000, price: 300, lineTotalInMinorUnits: 30000, lineTotal: 300 }], total: 300, totalInMinorUnits: 30000, currency: "INR", paymentStatus: "demo_unpaid", inventoryPool: "demo", status: "placed", createdAt: new Date(now - 20 * day) },
        ]);

        const rawAi = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { retryOptions: { attempts: 1 } } });
        let providerCalls = 0;
        const budgetAi = {
            models: {
                async generateContent(args) {
                    if (providerCalls >= MAX_PROVIDER_CALLS) {
                        const err = new Error("BUDGET_EXHAUSTED");
                        err.code = "BUDGET_EXHAUSTED";
                        throw err;
                    }
                    providerCalls += 1;
                    return rawAi.models.generateContent(args);
                },
            },
        };

        const adminCtx = { id: admin._id.toString(), role: "admin" };
        const scenarios = [
            { id: "A", q: "How is my coffee shop performing over the last 30 days?", preset: "last_30d" },
            { id: "B", q: "What are my top three products by quantity ordered?", preset: "last_30d" },
            { id: "C", q: "Which products are low in demo stock?", preset: "last_30d" },
            { id: "D", q: "Compare this week with last week.", preset: "this_week" },
        ];

        const results = [];
        let lastBResult = null;
        for (const s of scenarios) {
            if (providerCalls >= MAX_PROVIDER_CALLS) {
                results.push({ id: s.id, question: s.q, status: "NOT_RUN_BUDGET_EXHAUSTED" });
                continue;
            }
            const before = providerCalls;
            const t0 = Date.now();
            const res = await runBusinessAnalyst({
                message: s.q,
                dateRangeInput: { preset: s.preset },
                timezone: "Asia/Kolkata",
                user: adminCtx,
                requestId: `eval-${s.id}`,
                aiClient: budgetAi,
                models: [FALLBACK_MODELS[0]], // Single model to avoid burning budget on fallbacks
            });
            const entry = {
                id: s.id,
                question: s.q,
                modelSelected: res.modelSelected,
                fallbackUsed: res.fallbackUsed,
                tools: res.evidence.map((e) => e.tool),
                providerCallsUsed: providerCalls - before,
                durationMs: Date.now() - t0,
                answerPreview: res.answer.slice(0, 200),
            };
            results.push(entry);
            if (s.id === "B") lastBResult = res;
        }

        // Scenario E: Follow-up only if budget remains
        if (lastBResult && providerCalls + 2 <= MAX_PROVIDER_CALLS) {
            const before = providerCalls;
            const t0 = Date.now();
            const resE = await runBusinessAnalyst({
                message: "What about last month?",
                dateRangeInput: { preset: "previous_month" },
                timezone: "Asia/Kolkata",
                history: [
                    { role: "user", content: "What are my top three products by quantity ordered?" },
                    { role: "assistant", content: lastBResult.summary },
                ],
                user: adminCtx,
                requestId: "eval-E",
                aiClient: budgetAi,
                models: [FALLBACK_MODELS[0]],
            });
            results.push({
                id: "E",
                question: "What about last month?",
                modelSelected: resE.modelSelected,
                fallbackUsed: resE.fallbackUsed,
                tools: resE.evidence.map((e) => e.tool),
                providerCallsUsed: providerCalls - before,
                durationMs: Date.now() - t0,
                answerPreview: resE.answer.slice(0, 200),
            });
        } else {
            results.push({ id: "E", question: "What about last month?", status: "NOT_RUN_BUDGET_CONSERVED" });
        }

        console.log(JSON.stringify({ totalProviderCalls: providerCalls, maxBudget: MAX_PROVIDER_CALLS, results }, null, 2));
    } finally {
        await mongoose.disconnect();
        await replSet.stop();
    }
}

main().catch((err) => {
    console.error("EVAL_ERROR:", err.message);
    process.exit(1);
});
