const express = require("express");
const jwt = require("jsonwebtoken");
const Order = require("../models/Order");

const router = express.Router();

// Middleware
const verifyToken = (req, res, next) => {
    const token = req.header("Authorization")?.replace("Bearer ", "");

    if (!token) {
        return res.status(401).json({
            message: "Access denied",
        });
    }

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({
            message: "Invalid token",
        });
    }
};

// Create Order
router.post("/", verifyToken, async (req, res) => {
    try {
        const { items, total } = req.body;

        const order = new Order({
            userId: req.user.id,
            items,
            total,
        });

        await order.save();

        res.status(201).json({
            message: "Order placed successfully",
            order,
        });
    } catch (error) {
        res.status(500).json({
            message: error.message,
        });
    }
});
// Get Logged-in User Orders
router.get("/my-orders", verifyToken, async (req, res) => {
    try {
        const orders = await Order.find({
            userId: req.user.id,
        }).sort({ createdAt: -1 });

        res.status(200).json(orders);
    } catch (error) {
        res.status(500).json({
            message: error.message,
        });
    }
});

module.exports = router;