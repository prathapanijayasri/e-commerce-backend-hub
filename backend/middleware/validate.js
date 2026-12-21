/**
 * Recursively detects MongoDB operator / dot-notation keys ($ne, $gt, a.b, etc.)
 * to defend against NoSQL injection payloads.
 */
function hasUnsafeKey(value) {
    if (value === null || typeof value !== "object") {
        return false;
    }

    if (Array.isArray(value)) {
        return value.some(hasUnsafeKey);
    }

    for (const key of Object.keys(value)) {
        if (key.startsWith("$") || key.includes(".") || key === "__proto__" || key === "constructor" || key === "prototype") {
            return true;
        }
        if (hasUnsafeKey(value[key])) {
            return true;
        }
    }

    return false;
}

/**
 * Validates req.body against a Zod schema and blocks unsafe NoSQL keys.
 */
function validateBody(schema) {
    return (req, res, next) => {
        if (hasUnsafeKey(req.body)) {
            return res.status(400).json({
                message: "Invalid request payload.",
                code: "UNSAFE_INPUT",
            });
        }

        const result = schema.safeParse(req.body);
        if (!result.success) {
            const firstIssue = result.error.issues[0];
            return res.status(400).json({
                message: firstIssue ? firstIssue.message : "Invalid request payload.",
                code: "VALIDATION_ERROR",
            });
        }

        req.body = result.data;
        return next();
    };
}

module.exports = {
    validateBody,
    hasUnsafeKey,
};
