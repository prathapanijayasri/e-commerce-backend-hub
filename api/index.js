const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const orderRoutes = require("../backend/routes/orderRoutes");
const authRoutes = require("../backend/routes/authRoutes");
const productRoutes = require("../backend/routes/productRoutes");
const chatRoutes = require("../backend/routes/chat");

const app = express();

// CORS - allow same-origin Vercel requests and local dev
app.use(cors({
    origin: [
        "http://localhost:5173",
        "http://localhost:3000",
        /\.vercel\.app$/,
    ],
    credentials: true,
}));

app.use(express.json());

// Routes
app.use("/api/orders", orderRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/chat", chatRoutes);

// MongoDB - reuse connection across serverless invocations
let isConnected = false;
const connectDB = async () => {
    if (isConnected) return;
    try {
        await mongoose.connect(process.env.MONGO_URI);
        isConnected = true;
        console.log("✅ MongoDB Connected");
    } catch (err) {
        console.error("❌ MongoDB Connection Error:", err);
    }
};

// Vercel serverless handler
module.exports = async (req, res) => {
    await connectDB();
    return app(req, res);
};
