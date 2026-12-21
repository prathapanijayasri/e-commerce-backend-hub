require("dotenv").config();

const { connectDB } = require("../backend/config/db");
const { createApp } = require("../backend/app");

// Create shared Express app WITHOUT starting a listening server
const app = createApp();

// Vercel serverless handler
module.exports = async (req, res) => {
    try {
        await connectDB(process.env.MONGO_URI);
        return app(req, res);
    } catch (err) {
        console.error("❌ MongoDB Connection Error:", err.message);
        return res.status(503).json({
            message: "Database service is temporarily unavailable.",
            code: "DB_UNAVAILABLE",
        });
    }
};
