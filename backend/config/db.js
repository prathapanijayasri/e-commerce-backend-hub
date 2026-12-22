const mongoose = require("mongoose");

let cachedPromise = null;

/**
 * Connects to MongoDB using a cached promise and readyState check so
 * both standalone servers and serverless invocations safely reuse connections.
 */
async function connectDB(mongoUri) {
    const uri = mongoUri || process.env.MONGO_URI;
    if (!uri) {
        throw new Error("Missing required environment variable: MONGO_URI");
    }

    // 1 = connected
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    // 2 = connecting (reuse in-flight promise)
    if (cachedPromise) {
        return cachedPromise;
    }

    cachedPromise = mongoose
        .connect(uri, {
            serverSelectionTimeoutMS: 10000,
            socketTimeoutMS: 45000,
            maxPoolSize: 10,
            minPoolSize: 1,
        })
        .then((m) => m.connection)
        .catch((err) => {
            cachedPromise = null;
            throw err;
        });

    return cachedPromise;
}

async function disconnectDB() {
    cachedPromise = null;
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
    }
}

module.exports = {
    connectDB,
    disconnectDB,
};
