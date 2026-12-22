require("dotenv").config();
const http = require("http");

const { validateRequiredEnv } = require("./config/env");
const { connectDB, disconnectDB } = require("./config/db");
const { createApp } = require("./app");
const { initRealtimeServer } = require("./realtime/socketServer");

const env = validateRequiredEnv({ requireMongo: true, requireJwt: true });

if (!env.geminiApiKey) {
    console.warn("⚠️ GEMINI_API_KEY is not set. /api/chat will return 503 until configured.");
}

const app = createApp();
const server = http.createServer(app);
const realtime = initRealtimeServer(server);

// Connect to MongoDB using cached connection helper
connectDB(env.mongoUri)
    .then(() => console.log("✅ MongoDB Connected Successfully"))
    .catch((err) => console.log("❌ MongoDB Connection Error:", err.message));

// Start persistent HTTP + Socket.IO server (local dev / Render)
server.listen(env.port, "0.0.0.0", () => {
    console.log(`🚀 Server started on port ${env.port} (realtime: ${realtime ? "enabled" : "disabled"})`);
});

// Graceful shutdown
async function shutdown(signal) {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    try {
        if (realtime) await realtime.close();
        await new Promise((resolve) => server.close(resolve));
        await disconnectDB();
    } finally {
        process.exit(0);
    }
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
