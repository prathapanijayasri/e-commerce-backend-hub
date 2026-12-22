const jwt = require("jsonwebtoken");
const User = require("../models/User");

/**
 * Authenticates Socket.IO handshakes strictly via handshake.auth.token.
 * NEVER accepts JWTs from URL query parameters and NEVER logs tokens.
 */
async function authenticateSocket(socket, next) {
    try {
        // Reject tokens passed via query string
        if (socket.handshake.query && (socket.handshake.query.token || socket.handshake.query.jwt)) {
            return next(new Error("QUERY_TOKEN_FORBIDDEN"));
        }

        const rawToken = socket.handshake.auth?.token;
        if (typeof rawToken !== "string" || !rawToken.trim()) {
            return next(new Error("AUTH_REQUIRED"));
        }

        const token = rawToken.trim().startsWith("Bearer ")
            ? rawToken.trim().slice(7).trim()
            : rawToken.trim();

        const secret = process.env.JWT_SECRET;
        if (!secret) {
            return next(new Error("CONFIG_ERROR"));
        }

        const decoded = jwt.verify(token, secret);
        if (!decoded || !decoded.id) {
            return next(new Error("INVALID_TOKEN"));
        }

        const user = await User.findById(decoded.id).select("_id name email role").lean();
        if (!user) {
            return next(new Error("INVALID_TOKEN"));
        }

        socket.data.user = {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role === "admin" ? "admin" : "customer",
        };
        socket.data.tokenExpMs = typeof decoded.exp === "number" ? decoded.exp * 1000 : null;
        return next();
    } catch (err) {
        if (err && err.name === "TokenExpiredError") {
            return next(new Error("TOKEN_EXPIRED"));
        }
        return next(new Error("INVALID_TOKEN"));
    }
}

/**
 * Revalidates that the connected socket's JWT has not expired and the user
 * still exists in MongoDB. Returns false if the socket should be disconnected.
 */
async function revalidateSocketSession(socket) {
    try {
        const expMs = socket.data?.tokenExpMs;
        if (typeof expMs === "number" && Date.now() >= expMs) {
            return false;
        }
        const userId = socket.data?.user?.id;
        if (!userId) return false;
        const exists = await User.findById(userId).select("_id role").lean();
        if (!exists) return false;
        socket.data.user.role = exists.role === "admin" ? "admin" : "customer";
        return true;
    } catch {
        return false;
    }
}

module.exports = {
    authenticateSocket,
    revalidateSocketSession,
};
