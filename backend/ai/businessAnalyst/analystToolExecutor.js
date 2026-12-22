const User = require("../../models/User");
const { ANALYST_TOOLS } = require("./analystToolRegistry");
const { scrubSensitiveFields, hasForbiddenMongoOperator } = require("./analystSafety");

function withToolTimeout(promise, timeoutMs) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const err = new Error("Analytics tool timed out");
            err.code = "TOOL_TIMEOUT";
            reject(err);
        }, timeoutMs);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function stableArgsKey(toolName, args) {
    const sorted = Object.keys(args || {})
        .sort()
        .reduce((acc, k) => {
            acc[k] = args[k];
            return acc;
        }, {});
    return `${toolName}:${JSON.stringify(sorted)}`;
}

/**
 * Executes a single approved read-only analytics tool for an authenticated admin.
 * Re-validates role, allowlist, operators, strict Zod schema, timeout, and size limits.
 */
async function executeAnalystTool({ toolName, rawArgs = {}, user, cache, maxResponseChars = 12000 }) {
    if (!user || !user.id || user.role !== "admin") {
        return {
            ok: false,
            toolName,
            code: "ADMIN_REQUIRED",
            error: "Admin authorization required for analytics tools.",
        };
    }

    // Re-verify live DB role before EVERY tool execution (blocks mid-request demotion/deletion)
    const liveUser = await User.findById(user.id).select("role").lean();
    if (!liveUser || liveUser.role !== "admin") {
        return {
            ok: false,
            toolName,
            code: "ADMIN_REQUIRED",
            error: "Admin privileges are no longer valid.",
        };
    }

    const tool = ANALYST_TOOLS[toolName];
    if (!tool || !tool.readOnly) {
        return {
            ok: false,
            toolName,
            code: "UNKNOWN_TOOL",
            error: `Tool "${toolName}" is not an approved read-only analytics tool.`,
        };
    }

    if (hasForbiddenMongoOperator(rawArgs)) {
        return {
            ok: false,
            toolName,
            code: "FORBIDDEN_QUERY_OPERATOR",
            error: "Arbitrary query operators or dotted field paths are not allowed.",
        };
    }

    const parsed = tool.schema.safeParse(rawArgs);
    if (!parsed.success) {
        return {
            ok: false,
            toolName,
            code: "INVALID_ARGS",
            error: parsed.error.issues.map((i) => `${i.path.join(".") || "args"}: ${i.message}`).join("; "),
        };
    }

    const dedupeKey = stableArgsKey(toolName, parsed.data);
    if (cache && cache.has(dedupeKey)) {
        return { ...cache.get(dedupeKey), deduplicated: true };
    }

    const startedAt = Date.now();
    try {
        const rawResult = await withToolTimeout(tool.handler(parsed.data), tool.timeoutMs || 10000);
        const sanitized = scrubSensitiveFields(rawResult);
        const serialized = JSON.stringify(sanitized);
        const truncated = serialized.length > maxResponseChars;

        const outcome = {
            ok: true,
            toolName,
            durationMs: Date.now() - startedAt,
            data: truncated
                ? { ...sanitized, _truncated: true, items: Array.isArray(sanitized.items) ? sanitized.items.slice(0, 10) : undefined }
                : sanitized,
        };

        if (cache) cache.set(dedupeKey, outcome);
        return outcome;
    } catch (err) {
        return {
            ok: false,
            toolName,
            durationMs: Date.now() - startedAt,
            code: err?.code || "TOOL_ERROR",
            error: err?.isOperational ? err.message : "Failed to execute analytics query.",
        };
    }
}

module.exports = {
    executeAnalystTool,
};
