const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();
const orderRoutes = require("./routes/orderRoutes");
const authRoutes = require("./routes/authRoutes");
const productRoutes = require("./routes/productRoutes");
const chatRoutes = require("./routes/chat");   // 👈 1. add this line

const app = express();

// Middleware
app.use(cors({
    origin: [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://e-commerce-backend-hub.vercel.app",
        /\.vercel\.app$/,
    ],
    credentials: true,
}));
app.use(express.json());
app.use("/api/orders", orderRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/chat", chatRoutes);   // 👈 2. add this line

// MongoDB Connection
mongoose
    .connect(process.env.MONGO_URI)
    .then(() => console.log("✅ MongoDB Connected Successfully"))
    .catch((err) => console.log("❌ MongoDB Connection Error:", err));

// Home Route
app.get("/", (req, res) => {
    res.send("Backend Running");
});

// Start Server
const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
    console.log(`🚀 Server started on port ${PORT}`);
});