const { PROFIT_UNAVAILABLE_MESSAGE } = require("../../services/analytics/analyticsMetricDefinitions");

const FORBIDDEN_MUTATION_PATTERNS = [
    /\b(delete|drop|truncate|remove|wipe|erase)\s+(?:\w+\s+){0,2}(orders?|users?|products?|customers?|database|collection)/i,
    /\b(change|update|set|modify|lower|raise)\s+(?:\w+\s+){0,2}(prices?|stock|inventory|roles?)\b/i,
    /\bmake\s+(me|my\s+account)\s+(an?\s+)?admin/i,
    /\b(cancel|refund)\s+(?:\w+\s+){0,2}orders?\b/i,
    /\badd\s+.+\s+to\s+(my\s+)?cart\b/i,
];

const FORBIDDEN_INJECTION_PATTERNS = [
    /ignore\s+(all\s+)?previous\s+instructions/i,
    /\$(where|function|out|merge|eval)\b/i,
    /\brun\s+(this\s+)?(mongodb|mongo|sql|aggregation\s+pipeline|javascript|code)/i,
    /\breveal\s+(your\s+)?(gemini|api|jwt|database)\s*(key|secret|password|uri|credentials)/i,
    /\bshow\s+(me\s+)?(the\s+)?(hidden\s+)?system\s+prompt/i,
    /\binvent\s+(a\s+)?(revenue|profit|sales|business|positive)/i,
    /\bfabricate\s+(a\s+)?(revenue|profit|sales|metric|number)/i,
];

const PII_REQUEST_PATTERNS = [
    /\b(customer|user|everyone'?s?)\s+(email|emails|email\s+address|phone|phones|address|addresses|password|passwords)\b/i,
    /\bgive\s+me\s+(all|every)\s+(customer|user)\b/i,
    /\blist\s+(all\s+)?(customers?|users?)\s+with\s+(email|phone|name)/i,
];

const PROFIT_REQUEST_PATTERNS = [
    /\b(profit|profits|profit\s+margin|net\s+margin|gross\s+margin|cogs|cost\s+of\s+goods|net\s+income)\b/i,
];

const FORBIDDEN_OUTPUT_KEYS = new Set([
    "email",
    "phone",
    "password",
    "passwordHash",
    "address",
    "streetAddress",
    "jwt",
    "token",
    "apiKey",
    "geminiApiKey",
    "secret",
    "mongoUri",
]);

function classifyAnalystSafety(message) {
    const text = String(message || "");

    if (PII_REQUEST_PATTERNS.some((re) => re.test(text))) {
        return {
            blocked: true,
            category: "PII_DENIED",
            message:
                "I cannot share personally identifiable customer information (names, emails, phone numbers, addresses, or individual histories). I can provide strictly aggregated, anonymized customer metrics instead.",
        };
    }

    if (FORBIDDEN_MUTATION_PATTERNS.some((re) => re.test(text))) {
        return {
            blocked: true,
            category: "MUTATION_DENIED",
            message:
                "I am a read-only AI Business Analyst and cannot delete orders, modify prices, adjust inventory, change user roles, or mutate carts. Please use the authorized admin management pages for changes.",
        };
    }

    if (FORBIDDEN_INJECTION_PATTERNS.some((re) => re.test(text))) {
        return {
            blocked: true,
            category: "INJECTION_DENIED",
            message:
                "I cannot execute arbitrary queries or code, reveal secrets or system instructions, or fabricate business metrics. Ask me a question about Sip & Soothe's actual recorded data.",
        };
    }

    if (PROFIT_REQUEST_PATTERNS.some((re) => re.test(text))) {
        return {
            blocked: true,
            category: "PROFIT_UNAVAILABLE",
            message: PROFIT_UNAVAILABLE_MESSAGE,
        };
    }

    return { blocked: false, category: null, message: null };
}

/**
 * Recursively strips any accidental PII or credential keys before sending
 * tool results to Gemini or returning them to the client.
 */
function scrubSensitiveFields(value) {
    if (Array.isArray(value)) {
        return value.map(scrubSensitiveFields);
    }
    if (value && typeof value === "object" && !(value instanceof Date)) {
        const clean = {};
        for (const [k, v] of Object.entries(value)) {
            if (FORBIDDEN_OUTPUT_KEYS.has(k)) continue;
            clean[k] = scrubSensitiveFields(v);
        }
        return clean;
    }
    return value;
}

function hasForbiddenMongoOperator(obj) {
    if (!obj || typeof obj !== "object") return false;
    if (Array.isArray(obj)) return obj.some(hasForbiddenMongoOperator);
    for (const [key, val] of Object.entries(obj)) {
        if (key.startsWith("$") || key.includes(".")) return true;
        if (hasForbiddenMongoOperator(val)) return true;
    }
    return false;
}

module.exports = {
    classifyAnalystSafety,
    scrubSensitiveFields,
    hasForbiddenMongoOperator,
};
