const { FALLBACK_MODELS } = require("../agentConfig");
const { sendAgentTurn } = require("../geminiClient");
const { resolveAnalyticsDateRange } = require("../../services/analytics/analyticsDateUtils");
const { buildAnalystSystemPrompt } = require("./analystPrompt");
const { getAnalystFunctionDeclarations } = require("./analystToolRegistry");
const { executeAnalystTool } = require("./analystToolExecutor");
const { classifyAnalystSafety } = require("./analystSafety");
const {
    buildEvidenceAndArtifacts,
    findUnsupportedNumbers,
    buildDeterministicSummary,
} = require("./analystResponseValidator");
const { recordAuditLog } = require("../../services/admin/auditService");

const ANALYST_MAX_ITERATIONS = 4;
const ANALYST_MAX_TOOL_CALLS = 6;
const ANALYST_TOTAL_TIMEOUT_MS = 25000;
const ANALYST_MODEL_TIMEOUT_MS = 12000;

/**
 * Selects a sensible deterministic tool plan for fallback mode when Gemini is
 * unavailable, rate-limited, or times out.
 */
function selectFallbackTools(message) {
    const q = String(message || "").toLowerCase();
    const tools = [];
    if (/top|best[- ]?sell|popular|product/.test(q)) tools.push("getTopProducts");
    if (/categor/.test(q)) tools.push("getCategoryPerformance");
    if (/stock|inventory|replenish|low/.test(q)) tools.push("getInventoryInsights");
    if (/hour|busy|peak|time of day|weekend/.test(q)) tools.push("getPeakOrderingHours");
    if (/together|pair|bundle|combin/.test(q)) tools.push("getProductCombinations");
    if (/return|retain|retention|repeat/.test(q)) tools.push("getCustomerRetention");
    if (/customer|buyer|segment/.test(q)) tools.push("getCustomerInsights");
    if (/compare|week|month|previous|versus|\bvs\b/.test(q)) tools.push("compareBusinessPeriods");
    if (/fulfill|prepar|ready|how long|duration/.test(q)) tools.push("getFulfillmentInsights");
    if (/cancel/.test(q)) tools.push("getCancellationInsights");
    if (/trend|daily|weekly|monthly/.test(q)) tools.push("getOrderTrends");
    if (tools.length === 0 || /overview|perform|report|revenue|order/.test(q)) {
        tools.unshift("getBusinessOverview");
    }
    return [...new Set(tools)].slice(0, ANALYST_MAX_TOOL_CALLS);
}

/**
 * Runs the bounded, admin-only, read-only AI Business Analyst agent.
 */
async function runBusinessAnalyst({
    message,
    dateRangeInput,
    timezone,
    history = [],
    user,
    requestId,
    aiClient = null,
    apiKey = process.env.GEMINI_API_KEY,
    models = FALLBACK_MODELS,
}) {
    const startedAt = Date.now();
    const defaultRange = resolveAnalyticsDateRange({
        preset: dateRangeInput?.preset || "last_30d",
        startDate: dateRangeInput?.startDate,
        endDate: dateRangeInput?.endDate,
        timezone,
    });

    const toolExecutions = [];
    const cache = new Map();
    const logMeta = { status: "complete", errorCategory: null, fallbackUsed: false };

    const finish = async (answer, extraLimitations = [], extra = {}) => {
        const artifacts = buildEvidenceAndArtifacts(toolExecutions, defaultRange);
        const allLimitations = [...new Set([...artifacts.limitations, ...extraLimitations])];

        // Record minimal operational audit entry (no secrets, no raw PII, no raw prompts)
        await recordAuditLog({
            administratorId: user.id,
            action: "analyst.query",
            entityType: "analytics",
            entityId: requestId || "analyst",
            before: null,
            after: {
                tools: toolExecutions.map((t) => t.toolName),
                status: logMeta.status,
                fallbackUsed: logMeta.fallbackUsed,
                errorCategory: logMeta.errorCategory,
                durationMs: Date.now() - startedAt,
                dateRange: `${defaultRange.startKey}..${defaultRange.endInclusiveKey}`,
            },
            reason: "Admin AI Business Analyst query",
            requestId: requestId || "",
        }).catch(() => {});

        return {
            answer,
            summary: buildDeterministicSummary(toolExecutions, defaultRange),
            dateRange: {
                preset: defaultRange.preset,
                start: defaultRange.start.toISOString(),
                end: defaultRange.endExclusive.toISOString(),
                startKey: defaultRange.startKey,
                endInclusiveKey: defaultRange.endInclusiveKey,
                timezone: defaultRange.timezone,
            },
            metrics: artifacts.metrics,
            charts: artifacts.charts,
            recommendations: artifacts.recommendations,
            evidence: artifacts.evidence,
            limitations: allLimitations,
            fallbackUsed: logMeta.fallbackUsed,
            modelSelected: extra.modelSelected || null,
            generatedAt: new Date().toISOString(),
        };
    };

    // Deterministic pre-check for PII, mutations, prompt injection, and profit requests
    const safety = classifyAnalystSafety(message);
    if (safety.blocked) {
        logMeta.status = "blocked";
        logMeta.errorCategory = safety.category;
        return finish(safety.message, [
            safety.category === "PROFIT_UNAVAILABLE"
                ? "Cost-of-goods data is not stored in Sip & Soothe."
                : "Request declined by read-only privacy & security policy.",
        ]);
    }

    const baseToolArgs = {
        preset: defaultRange.preset,
        ...(defaultRange.preset === "custom"
            ? { startDate: defaultRange.startKey, endDate: defaultRange.endInclusiveKey }
            : {}),
        timezone: defaultRange.timezone,
    };

    const runFallback = async (reasonNote, errorCategory) => {
        logMeta.fallbackUsed = true;
        logMeta.status = "fallback";
        logMeta.errorCategory = errorCategory;
        const plan = selectFallbackTools(message);
        for (const name of plan) {
            const args = name === "compareBusinessPeriods" ? { timezone: defaultRange.timezone } : baseToolArgs;
            const res = await executeAnalystTool({ toolName: name, rawArgs: args, user, cache });
            toolExecutions.push(res);
        }
        return finish(
            `[Deterministic Summary — AI unavailable] ${buildDeterministicSummary(toolExecutions, defaultRange)}`,
            [reasonNote]
        );
    };

    if (!aiClient && !apiKey) {
        return runFallback(
            "GEMINI_API_KEY is not configured; returned deterministic analytics summary instead.",
            "AI_NOT_CONFIGURED"
        );
    }

    const state = {
        modelCalls: 0,
        retries: 0,
        fallbacks: 0,
        selectedModel: null,
        deadlineAt: startedAt + ANALYST_TOTAL_TIMEOUT_MS,
        tokenUsage: { promptTokens: 0, candidatesTokens: 0, totalTokens: 0 },
    };

    const systemInstruction = buildAnalystSystemPrompt({ defaultDateRange: defaultRange });
    const functionDeclarations = getAnalystFunctionDeclarations();
    const contents = [
        ...history.slice(-6).map((h) => ({
            role: h.role === "assistant" ? "model" : "user",
            parts: [{ text: h.content }],
        })),
        { role: "user", parts: [{ text: message }] },
    ];

    let iterations = 0;
    let totalCalls = 0;

    while (iterations < ANALYST_MAX_ITERATIONS) {
        iterations += 1;

        let turn;
        try {
            turn = await sendAgentTurn({
                aiClient,
                apiKey,
                models,
                systemInstruction,
                functionDeclarations,
                contents,
                timeoutMs: ANALYST_MODEL_TIMEOUT_MS,
                state,
            });
        } catch (err) {
            const cat = err?.status === 429 || err?.code === "RATE_LIMIT" ? "RATE_LIMIT" : err?.code || "AI_UNAVAILABLE";
            return runFallback(
                `Gemini was temporarily unavailable (${cat}); returned deterministic analytics summary.`,
                cat
            );
        }

        if (!turn.functionCalls || turn.functionCalls.length === 0) {
            const prose = (turn.text || "").trim();
            const unsupported = findUnsupportedNumbers(prose, toolExecutions);
            if (!prose || unsupported.length > 0) {
                logMeta.fallbackUsed = unsupported.length > 0;
                logMeta.errorCategory = unsupported.length > 0 ? "UNSUPPORTED_NUMBERS_REPLACED" : null;
                const safeText = buildDeterministicSummary(toolExecutions, defaultRange);
                return finish(
                    safeText,
                    unsupported.length > 0
                        ? ["Replaced ungrounded numerical prose with a deterministic backend-verified summary."]
                        : [],
                    { modelSelected: turn.modelName }
                );
            }
            return finish(prose, [], { modelSelected: turn.modelName });
        }

        const modelContent = turn.rawModelContent && Array.isArray(turn.rawModelContent.parts)
            ? { role: turn.rawModelContent.role || "model", parts: turn.rawModelContent.parts }
            : {
                  role: "model",
                  parts: turn.functionCalls.map((fc) => ({
                      functionCall: { ...(fc.id ? { id: fc.id } : {}), name: fc.name, args: fc.args || {} },
                  })),
              };

        const responseParts = [];
        for (const fc of turn.functionCalls) {
            if (totalCalls >= ANALYST_MAX_TOOL_CALLS) {
                logMeta.status = "partial";
                logMeta.errorCategory = "MAX_TOOL_CALLS";
                return finish(
                    buildDeterministicSummary(toolExecutions, defaultRange),
                    ["Execution tool limit reached; returning partial grounded summary."],
                    { modelSelected: turn.modelName }
                );
            }
            totalCalls += 1;
            const res = await executeAnalystTool({
                toolName: fc.name,
                rawArgs: fc.args || {},
                user,
                cache,
            });
            toolExecutions.push(res);
            responseParts.push({
                functionResponse: {
                    ...(fc.id ? { id: fc.id } : {}),
                    name: fc.name,
                    response: res,
                },
            });
        }

        contents.push(modelContent);
        contents.push({ role: "user", parts: responseParts });
    }

    logMeta.status = "partial";
    logMeta.errorCategory = "MAX_ITERATIONS";
    return finish(
        buildDeterministicSummary(toolExecutions, defaultRange),
        ["Execution round limit reached; returning grounded summary from executed tools."],
        { modelSelected: state.selectedModel }
    );
}

module.exports = {
    ANALYST_MAX_ITERATIONS,
    ANALYST_MAX_TOOL_CALLS,
    runBusinessAnalyst,
    selectFallbackTools,
};
