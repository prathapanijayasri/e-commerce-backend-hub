require("dotenv").config();

const { validateRequiredEnv } = require("./config/env");
const { connectDB } = require("./config/db");
const { createApp } = require("./app");

const env = validateRequiredEnv({ requireMongo: true, requireJwt: true });

if (!env.geminiApiKey) {
    console.warn("⚠️ GEMINI_API_KEY is not set. /api/chat will return 503 until configured.");
}

const app = createApp();

// Connect to MongoDB using cached connection helper
connectDB(env.mongoUri)
    .then(() => console.log("✅ MongoDB Connected Successfully"))
    .catch((err) => console.log("❌ MongoDB Connection Error:", err.message));

// Start standalone HTTP server (local dev / Render)
app.listen(env.port, () => {
    console.log(`🚀 Server started on port ${env.port}`);
});
