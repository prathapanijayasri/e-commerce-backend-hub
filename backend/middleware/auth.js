const jwt = require("jsonwebtoken");
const User = require("../models/User");

/**
 * Verifies a Bearer JWT token and loads the authenticated user.
 *
 * Security note: The frontend currently stores Bearer JWTs in localStorage
 * for compatibility. A future phase should evaluate HttpOnly, Secure,
 * SameSite cookies to mitigate XSS token theft.
 */
async function verifyToken(req, res, next) {
    try {
        const authHeader = req.header("Authorization") || "";
        if (!authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                message: "Access denied. Authentication required.",
                code: "AUTH_REQUIRED",
            });
        }

        const token = authHeader.slice(7).trim();
        if (!token) {
            return res.status(401).json({
                message: "Access denied. Authentication required.",
                code: "AUTH_REQUIRED",
            });
        }

        const secret = process.env.JWT_SECRET;
        if (!secret) {
            return res.status(500).json({
                message: "Server authentication is not configured.",
                code: "CONFIG_ERROR",
            });
        }

        const decoded = jwt.verify(token, secret);
        if (!decoded || !decoded.id) {
            return res.status(401).json({
                message: "Invalid authentication token.",
                code: "INVALID_TOKEN",
            });
        }

        const user = await User.findById(decoded.id).select("_id name email role").lean();
        if (!user) {
            return res.status(401).json({
                message: "Invalid authentication token.",
                code: "INVALID_TOKEN",
            });
        }

        // Treat legacy user records without a role as "customer"
        req.user = {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role === "admin" ? "admin" : "customer",
        };

        return next();
    } catch (err) {
        if (err.name === "TokenExpiredError") {
            return res.status(401).json({
                message: "Session expired. Please log in again.",
                code: "TOKEN_EXPIRED",
            });
        }

        if (err.name === "JsonWebTokenError" || err.name === "CastError") {
            return res.status(401).json({
                message: "Invalid authentication token.",
                code: "INVALID_TOKEN",
            });
        }

        return next(err);
    }
}

/**
 * Requires the authenticated user to have the "admin" role.
 * Must be placed after verifyToken in the middleware chain.
 */
function requireAdmin(req, res, next) {
    if (!req.user) {
        return res.status(401).json({
            message: "Access denied. Authentication required.",
            code: "AUTH_REQUIRED",
        });
    }

    if (req.user.role !== "admin") {
        return res.status(403).json({
            message: "Forbidden. Admin privileges required.",
            code: "ADMIN_REQUIRED",
        });
    }

    return next();
}

/**
 * Optional authentication for public AI chat:
 * - No Authorization header => guest access (req.user = null).
 * - Invalid / expired Authorization header => 401 Unauthorized
 *   (NEVER silently downgrades an invalid token to guest access).
 */
async function optionalAuth(req, res, next) {
    const authHeader = req.header("Authorization") || "";
    if (!authHeader) {
        req.user = null;
        return next();
    }
    return verifyToken(req, res, next);
}

module.exports = {
    verifyToken,
    optionalAuth,
    requireAdmin,
};
