class AppError extends Error {
    constructor(statusCode, message, code = "ERROR") {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
    }
}

function notFoundHandler(req, res) {
    return res.status(404).json({
        message: "Route not found.",
        code: "NOT_FOUND",
    });
}

function errorHandler(err, req, res, next) {
    const isProduction = process.env.NODE_ENV === "production";

    let statusCode = err.statusCode || 500;
    let message = err.isOperational ? err.message : "An unexpected error occurred.";
    let code = err.code || "INTERNAL_ERROR";

    // Invalid JSON body
    if (err.type === "entity.parse.failed") {
        statusCode = 400;
        message = "Invalid JSON payload.";
        code = "INVALID_JSON";
    }
    // Payload exceeds configured size limit
    else if (err.type === "entity.too.large") {
        statusCode = 413;
        message = "Request payload is too large.";
        code = "PAYLOAD_TOO_LARGE";
    }
    // Mongoose invalid ObjectId / CastError
    else if (err.name === "CastError") {
        statusCode = 400;
        message = "Invalid identifier format.";
        code = "INVALID_ID";
    }
    // Mongoose validation error
    else if (err.name === "ValidationError") {
        statusCode = 400;
        message = "Validation failed.";
        code = "VALIDATION_ERROR";
    }
    // MongoDB duplicate key error
    else if (err.code === 11000) {
        statusCode = 409;
        message = "A record with this value already exists.";
        code = "DUPLICATE_RECORD";
    }
    // JWT errors
    else if (err.name === "TokenExpiredError") {
        statusCode = 401;
        message = "Session expired. Please log in again.";
        code = "TOKEN_EXPIRED";
    } else if (err.name === "JsonWebTokenError") {
        statusCode = 401;
        message = "Invalid authentication token.";
        code = "INVALID_TOKEN";
    }
    // CORS rejected origin
    else if (err.message === "Not allowed by CORS") {
        statusCode = 403;
        message = "Origin not allowed.";
        code = "CORS_FORBIDDEN";
    }

    // Safe structured logging (never log req.body, Authorization headers, or secrets)
    if (statusCode >= 500) {
        if (isProduction) {
            console.error(`[ERROR] ${req.method} ${req.originalUrl} -> ${statusCode} (${code})`);
        } else {
            console.error(`[ERROR] ${req.method} ${req.originalUrl} -> ${statusCode}:`, err.message);
        }
    }

    return res.status(statusCode).json({
        message,
        code,
    });
}

module.exports = {
    AppError,
    notFoundHandler,
    errorHandler,
};
