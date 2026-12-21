const crypto = require("crypto");

// Per-process concurrency limiter keyed by userId (or "guest")
const activeCounts = new Map();

function createRequestId() {
    return `ai-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

function acquireConcurrencySlot(actorKey, maxConcurrent) {
    const current = activeCounts.get(actorKey) || 0;
    if (current >= maxConcurrent) {
        return false;
    }
    activeCounts.set(actorKey, current + 1);
    return true;
}

function releaseConcurrencySlot(actorKey) {
    const current = activeCounts.get(actorKey) || 0;
    if (current <= 1) {
        activeCounts.delete(actorKey);
    } else {
        activeCounts.set(actorKey, current - 1);
    }
}

function createAgentState({ requestId, user, messages, config, inputSource = "text" }) {
    const actorKey = user ? `user:${user.id}` : "guest";
    const startedAt = Date.now();
    const safeInputSource = inputSource === "voice" ? "voice" : "text";

    return {
        requestId: requestId || createRequestId(),
        proposalId: `prop-${crypto.randomBytes(8).toString("hex")}`,
        actorKey,
        inputSource: safeInputSource,
        user: user || null,
        isAuthenticated: Boolean(user && user.id),
        startedAt,
        deadlineAt: startedAt + config.totalTimeoutMs,
        iterations: 0,
        toolCalls: 0,
        modelCalls: 0,
        retries: 0,
        fallbacks: 0,
        selectedModel: null,
        tokenUsage: { promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
        toolExecutions: [],
        products: [],
        cartUpdated: false,
        cart: null,
        actions: [],
        pendingConfirmation: null,
        pendingConfirmations: [],
        // Latest user utterance used for server-side explicit intent checks
        latestUserMessage:
            [...messages].reverse().find((m) => m.role === "user")?.content || "",
        // Bounded conversation messages
        messages: messages.slice(-config.maxHistoryMessages),
    };
}

function recordAction(state, action) {
    if (!action || !action.type) return;
    if (!state.actions.some((a) => a.type === action.type && a.productCode === action.productCode)) {
        state.actions.push(action);
    }
}

function addProductsToState(state, products) {
    if (!Array.isArray(products)) return;
    const seen = new Set(state.products.map((p) => p.id || p.productCode));
    for (const p of products) {
        const key = p?.id || p?.productCode;
        if (!key || seen.has(key)) continue;
        seen.add(key);
        state.products.push(p);
    }
}

function logAgentSummary(state, { status, errorCategory = null, logLevel = "info" }) {
    if (logLevel === "silent") return;

    const summary = {
        event: "ai_agent_request",
        requestId: state.requestId,
        status,
        model: state.selectedModel,
        iterations: state.iterations,
        modelCalls: state.modelCalls,
        toolCalls: state.toolCalls,
        retries: state.retries,
        fallbacks: state.fallbacks,
        durationMs: Date.now() - state.startedAt,
        tools: state.toolExecutions.map((t) => ({ tool: t.tool, status: t.status, durationMs: t.durationMs })),
        tokenUsage: state.tokenUsage.totalTokens > 0 ? state.tokenUsage : undefined,
        ...(errorCategory ? { errorCategory } : {}),
    };

    if (status === "error" || status === "partial") {
        console.warn("[AI_AGENT]", JSON.stringify(summary));
    } else {
        console.info("[AI_AGENT]", JSON.stringify(summary));
    }
}

module.exports = {
    createRequestId,
    acquireConcurrencySlot,
    releaseConcurrencySlot,
    createAgentState,
    recordAction,
    addProductsToState,
    logAgentSummary,
};
