const { Server } = require("socket.io");
const { getRealtimeConfig } = require("./realtimeConfig");
const { authenticateSocket, revalidateSocketSession } = require("./socketAuth");
const { registerOrderSubscriptions } = require("./orderSubscriptions");
const { setRealtimeEmitter } = require("./orderEvents");

/**
 * Attaches Socket.IO to a persistent Node.js http.Server.
 * Reused by backend/server.js and isolated integration tests.
 * Never attached to Vercel serverless per-request handlers.
 */
function initRealtimeServer(httpServer, overrides = {}) {
    const config = { ...getRealtimeConfig(), ...overrides };

    if (!config.enabled) {
        setRealtimeEmitter(null);
        return null;
    }

    const allowedOrigins = config.corsOrigins;

    const io = new Server(httpServer, {
        cors: {
            origin: (origin, callback) => {
                if (!origin) return callback(null, true);
                const ok = allowedOrigins.some((allowed) =>
                    allowed instanceof RegExp ? allowed.test(origin) : allowed === origin
                );
                if (ok) return callback(null, true);
                return callback(new Error("Not allowed by CORS"));
            },
            credentials: true,
        },
        maxHttpBufferSize: config.maxHttpBufferSize,
        pingInterval: 25000,
        pingTimeout: 20000,
        transports: ["websocket", "polling"],
    });

    io.use(authenticateSocket);

    io.on("connection", (socket) => {
        registerOrderSubscriptions(socket, { maxSubsPerMinute: config.maxSubsPerMinute });

        // Periodic bounded session revalidation: disconnect expired or deleted accounts
        const timer = setInterval(async () => {
            const valid = await revalidateSocketSession(socket);
            if (!valid) {
                socket.emit("auth:expired", { code: "SESSION_EXPIRED", message: "Session expired." });
                socket.disconnect(true);
            }
        }, config.revalidateIntervalMs);

        if (typeof timer.unref === "function") timer.unref();

        socket.on("disconnect", () => {
            clearInterval(timer);
        });
    });

    setRealtimeEmitter(io);

    return {
        io,
        close: () =>
            new Promise((resolve) => {
                setRealtimeEmitter(null);
                io.close(() => resolve());
            }),
    };
}

module.exports = {
    initRealtimeServer,
};
