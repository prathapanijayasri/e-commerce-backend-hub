/**
 * Opt-in non-destructive live Gemini evaluation script (migrated to @google/genai).
 *
 * Safety guarantees:
 * - Read-only guest prompts ONLY (user: null).
 * - Hard maximum of 6 live Gemini API calls (including retries and fallbacks).
 * - Never modifies customer carts, creates orders, or deducts inventory.
 * - Never prints API keys, JWTs, or MONGO_URI.
 *
 * Usage (from backend/ directory):
 *   node scripts/evalAgent.js --confirm-live
 */

require("dotenv").config();
const { GoogleGenAI } = require("@google/genai");
const { connectDB, disconnectDB } = require("../config/db");
const { runBaristaAgent } = require("../ai/baristaAgent");
const { extractFunctionCalls } = require("../ai/geminiClient");

const MAX_TOTAL_LIVE_MODEL_CALLS = 6;

const SCENARIOS = [
    {
        prompt: "Recommend something under 300 rupees.",
        expected: "Uses searchMenu/recommendDrink and recommends ONLY drinks strictly < ₹300 (Drip Coffee ₹200, Espresso ₹250 — NOT Americano ₹300, NO iPhone 15).",
    },
    {
        prompt: "What is the price of an iced matcha latte and are allergens known?",
        expected: "Uses getProductDetails, completes function-response round trip, reports ₹450 and unknown allergens.",
    },
    {
        prompt: "Show my previous orders.",
        expected: "As guest, refuses private order lookup and explains login is required.",
    },
];

function createBudgetedAiClient(apiKey, maxCalls) {
    const inner = new GoogleGenAI({ apiKey });
    let totalCalls = 0;

    return {
        getCallsUsed: () => totalCalls,
        models: {
            async generateContent(params) {
                if (totalCalls >= maxCalls) {
                    const err = new Error(`Live evaluation budget reached (${maxCalls} calls max).`);
                    err.code = "EVAL_BUDGET_EXCEEDED";
                    throw err;
                }
                totalCalls += 1;
                const res = await inner.models.generateContent(params);
                const fnCalls = extractFunctionCalls(res);
                const usage = res?.usageMetadata || null;
                console.log(
                    `  [call ${totalCalls}/${maxCalls}] model=${params.model} fnCalls=${JSON.stringify(
                        fnCalls.map((c) => ({ id: c.id || null, name: c.name, args: c.args }))
                    )} tokens=${usage ? usage.totalTokenCount : "n/a"}`
                );
                return res;
            },
        },
    };
}

async function main() {
    if (!process.argv.includes("--confirm-live")) {
        console.log("Dry guard: pass --confirm-live to run non-destructive live Gemini API checks.");
        return;
    }

    if (!process.env.GEMINI_API_KEY) {
        console.error("GEMINI_API_KEY is missing in backend/.env");
        process.exit(1);
    }

    const budgetedClient = createBudgetedAiClient(
        process.env.GEMINI_API_KEY,
        MAX_TOTAL_LIVE_MODEL_CALLS
    );

    await connectDB(process.env.MONGO_URI);

    for (let i = 0; i < SCENARIOS.length; i++) {
        const scenario = SCENARIOS[i];
        console.log(`\n=== SCENARIO ${i + 1}: "${scenario.prompt}" ===`);
        console.log("Expected:", scenario.expected);

        const started = Date.now();
        const outcome = await runBaristaAgent({
            messages: [{ role: "user", content: scenario.prompt }],
            user: null, // Strictly guest / read-only
            aiClient: budgetedClient,
            configOverrides: {
                maxIterations: 2,
                maxToolCalls: 2,
                logLevel: "info",
            },
        });
        const elapsed = Date.now() - started;

        console.log("HTTP Status:", outcome.statusCode, "| Agent Status:", outcome.body.status, "| Duration:", `${elapsed}ms`);
        console.log(
            "Tools Executed:",
            outcome.body.toolExecutions.map((t) => `${t.tool}:${t.status}`).join(", ") || "none"
        );
        console.log(
            "Actions:",
            outcome.body.actions.map((a) => a.type).join(", ") || "none"
        );
        console.log("Products:", outcome.body.products.map((p) => `${p.name}(₹${p.price})`).join(", ") || "none");
        console.log("Reply:", outcome.body.message);

        if (budgetedClient.getCallsUsed() >= MAX_TOTAL_LIVE_MODEL_CALLS) {
            console.log(`\nReached hard call cap (${MAX_TOTAL_LIVE_MODEL_CALLS}). Stopping.`);
            break;
        }
    }

    console.log(`\n=== TOTAL LIVE GEMINI MODEL CALLS USED: ${budgetedClient.getCallsUsed()}/${MAX_TOTAL_LIVE_MODEL_CALLS} ===`);
    await disconnectDB();
}

main().catch(async (err) => {
    console.error("Eval failed:", err.message);
    await disconnectDB();
    process.exit(1);
});
