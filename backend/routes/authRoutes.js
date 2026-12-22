const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");

const User = require("../models/User");
const { validateBody } = require("../middleware/validate");

const registerSchema = z.object({
    name: z
        .string({ required_error: "Name is required." })
        .trim()
        .min(2, "Name must be at least 2 characters.")
        .max(100, "Name must be at most 100 characters."),
    email: z
        .string({ required_error: "Email is required." })
        .trim()
        .toLowerCase()
        .email("Please provide a valid email address.")
        .max(254, "Email address is too long."),
    password: z
        .string({ required_error: "Password is required." })
        .min(6, "Password must be at least 6 characters.")
        .max(128, "Password must be at most 128 characters."),
});

const loginSchema = z.object({
    email: z
        .string({ required_error: "Email is required." })
        .trim()
        .toLowerCase()
        .email("Please provide a valid email address.")
        .max(254, "Email address is too long."),
    password: z
        .string({ required_error: "Password is required." })
        .min(1, "Password is required.")
        .max(128, "Password must be at most 128 characters."),
});

function createAuthRoutes({ authLimiter } = {}) {
    const router = express.Router();
    const limiterMiddleware = authLimiter ? [authLimiter] : [];

    // REGISTER — always creates a "customer" account (never trusts client-supplied role)
    router.post("/register", ...limiterMiddleware, validateBody(registerSchema), async (req, res, next) => {
        try {
            const { name, email, password } = req.body;

            const existingUser = await User.findOne({ email }).select("_id").lean();
            if (existingUser) {
                return res.status(409).json({
                    message: "An account with this email already exists.",
                    code: "EMAIL_EXISTS",
                });
            }

            const hashedPassword = await bcrypt.hash(password, 10);

            await User.create({
                name,
                email,
                password: hashedPassword,
                role: "customer",
            });

            return res.status(201).json({
                message: "User registered successfully",
            });
        } catch (err) {
            if (err && err.code === 11000) {
                return res.status(409).json({
                    message: "An account with this email already exists.",
                    code: "EMAIL_EXISTS",
                });
            }
            return next(err);
        }
    });

    // LOGIN — returns generic message on invalid credentials to prevent email enumeration
    router.post("/login", ...limiterMiddleware, validateBody(loginSchema), async (req, res, next) => {
        try {
            const { email, password } = req.body;

            const secret = process.env.JWT_SECRET;
            if (!secret) {
                return res.status(500).json({
                    message: "Server authentication is not configured.",
                    code: "CONFIG_ERROR",
                });
            }

            const user = await User.findOne({ email }).select("_id name email password role").lean();
            if (!user) {
                return res.status(401).json({
                    message: "Invalid email or password.",
                    code: "INVALID_CREDENTIALS",
                });
            }

            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(401).json({
                    message: "Invalid email or password.",
                    code: "INVALID_CREDENTIALS",
                });
            }

            const token = jwt.sign(
                { id: user._id.toString() },
                secret,
                { expiresIn: "1d" }
            );

            return res.status(200).json({
                message: "Login successful",
                token,
                user: {
                    id: user._id.toString(),
                    name: user.name,
                    email: user.email,
                    role: user.role === "admin" ? "admin" : "customer",
                },
            });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

module.exports = createAuthRoutes;
