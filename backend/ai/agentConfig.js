const FALLBACK_MODELS = Object.freeze([
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-latest",
]);

function getAgentConfig(overrides = {}) {
    return {
        models: overrides.models || FALLBACK_MODELS,
        maxIterations: Number.parseInt(process.env.AI_MAX_ITERATIONS || "6", 10),
        maxToolCalls: Number.parseInt(process.env.AI_MAX_TOOL_CALLS || "10", 10),
        maxHistoryMessages: Number.parseInt(process.env.AI_MAX_HISTORY || "12", 10),
        maxMessageLength: Number.parseInt(process.env.AI_MAX_MESSAGE_LENGTH || "500", 10),
        maxToolResponseChars: Number.parseInt(process.env.AI_MAX_TOOL_RESPONSE_CHARS || "6000", 10),
        modelTimeoutMs: Number.parseInt(process.env.AI_TIMEOUT_MS || "15000", 10),
        totalTimeoutMs: Number.parseInt(process.env.AI_TOTAL_TIMEOUT_MS || "35000", 10),
        maxConcurrentPerUser: Number.parseInt(process.env.AI_MAX_CONCURRENT_PER_USER || "2", 10),
        confirmationTtlMs: Number.parseInt(process.env.AI_CONFIRMATION_TTL_MS || String(10 * 60 * 1000), 10),
        logLevel: process.env.AI_LOG_LEVEL || "info",
        ...overrides,
    };
}

module.exports = {
    FALLBACK_MODELS,
    getAgentConfig,
};
