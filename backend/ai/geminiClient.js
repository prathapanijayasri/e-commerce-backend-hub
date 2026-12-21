const { GoogleGenAI } = require("@google/genai");

function withTimeout(promise, timeoutMs) {
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const err = new Error("AI request timed out");
            err.code = "AI_TIMEOUT";
            reject(err);
        }, timeoutMs);
    });

    return Promise.race([promise, timeoutPromise]).finally(() => {
        clearTimeout(timer);
    });
}

function captureUsage(response, state) {
    const usage = response?.usageMetadata;
    if (!usage) return;
    state.tokenUsage.promptTokens += usage.promptTokenCount || 0;
    state.tokenUsage.candidatesTokens += usage.candidatesTokenCount || 0;
    state.tokenUsage.totalTokens += usage.totalTokenCount || 0;
}

/**
 * Scrubs any potential secrets (API keys, Bearer tokens) from diagnostic text.
 */
function sanitizeErrorDetail(err) {
    const raw = String(err?.message || "");
    const scrubbed = raw
        .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]")
        .replace(/key=[0-9A-Za-z_-]+/gi, "key=[REDACTED]")
        .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, "Bearer [REDACTED]");
    return scrubbed.slice(0, 240);
}

/**
 * Extracts function calls from a @google/genai response (or raw candidate parts).
 */
function extractFunctionCalls(response) {
    if (Array.isArray(response?.functionCalls)) {
        return response.functionCalls.filter((c) => c && typeof c.name === "string");
    }

    const parts = response?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return [];

    return parts
        .filter((p) => p && p.functionCall && typeof p.functionCall.name === "string")
        .map((p) => p.functionCall);
}

/**
 * Extracts plain text from a @google/genai response without throwing on functionCall parts.
 */
function extractText(response) {
    const parts = response?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
        const textParts = parts
            .filter((p) => p && typeof p.text === "string" && !p.thought)
            .map((p) => p.text);
        if (textParts.length > 0) return textParts.join("");
    }
    if (typeof response?.text === "string") {
        return response.text;
    }
    return "";
}

/**
 * Sends a single turn to Gemini using the official @google/genai SDK.
 * Preserves exact candidate Content (including thoughtSignature and function call IDs),
 * handles HTTP 400 sanitized diagnostics in dev, and avoids unnecessary 429 retry storms.
 */
async function sendAgentTurn({
    aiClient,
    apiKey,
    models,
    systemInstruction,
    functionDeclarations,
    contents,
    timeoutMs,
    state,
}) {
    const ai = aiClient || new GoogleGenAI({ apiKey });
    const isDev = process.env.NODE_ENV !== "production";
    let lastError = null;

    // Prioritize the model already selected earlier in this conversation so
    // thoughtSignatures stay consistent with the issuing model.
    const orderedModels = state.selectedModel
        ? [state.selectedModel, ...models.filter((m) => m !== state.selectedModel)]
        : [...models];

    let rateLimitCount = 0;

    for (let i = 0; i < orderedModels.length; i++) {
        const modelName = orderedModels[i];
        const remainingBudget = state.deadlineAt - Date.now();
        if (remainingBudget <= 500) {
            const timeoutErr = new Error("Overall agent execution timeout reached");
            timeoutErr.code = "AGENT_TIMEOUT";
            throw timeoutErr;
        }

        const effectiveTimeout = Math.min(timeoutMs, remainingBudget);

        try {
            state.modelCalls += 1;
            if (i > 0) state.fallbacks += 1;

            const config = {
                systemInstruction,
            };

            if (Array.isArray(functionDeclarations) && functionDeclarations.length > 0) {
                config.tools = [{ functionDeclarations }];
            }

            const response = await withTimeout(
                ai.models.generateContent({
                    model: modelName,
                    contents,
                    config,
                }),
                effectiveTimeout
            );

            if (!response) {
                throw new Error("Malformed empty model response");
            }

            captureUsage(response, state);
            state.selectedModel = modelName;

            const functionCalls = extractFunctionCalls(response);
            const text = functionCalls.length === 0 ? extractText(response) : "";
            const rawModelContent = response?.candidates?.[0]?.content || null;

            return {
                modelName,
                text,
                functionCalls,
                // Preserve exact Content object (role, parts, thoughtSignature, functionCall.id)
                rawModelContent,
            };
        } catch (err) {
            lastError = err;
            const status = err?.status || err?.statusCode || err?.code || "ERROR";

            if (status === 429) {
                rateLimitCount += 1;
            }

            if (isDev && status === 400) {
                console.warn(
                    `[AI_CLIENT] Model ${modelName} returned HTTP 400: ${sanitizeErrorDetail(err)}`
                );
            } else {
                console.warn(
                    `[AI_CLIENT] Model ${modelName} failed (${status}), trying fallback.`
                );
            }

            // Stop hammering fallbacks once 2 models hit quota/rate-limit (429)
            if (rateLimitCount >= 2) {
                const quotaErr = new Error("AI service quota temporarily reached.");
                quotaErr.status = 429;
                quotaErr.code = "RATE_LIMIT";
                throw quotaErr;
            }

            if (i < orderedModels.length - 1) state.retries += 1;
        }
    }

    throw lastError || new Error("All Gemini models failed");
}

module.exports = {
    sendAgentTurn,
    withTimeout,
    sanitizeErrorDetail,
    extractFunctionCalls,
    extractText,
};
