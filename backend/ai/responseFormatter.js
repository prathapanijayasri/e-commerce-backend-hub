const ALLOWED_ACTION_TYPES = new Set([
    "VIEW_CART",
    "REVIEW_CHECKOUT",
    "VIEW_ORDERS",
    "LOGIN_REQUIRED",
    "ADD_TO_CART",
    "CONFIRM_ACTION",
]);

function sanitizeActions(actions) {
    if (!Array.isArray(actions)) return [];
    return actions
        .filter((a) => a && typeof a.type === "string" && ALLOWED_ACTION_TYPES.has(a.type))
        .map((a) => {
            const safe = { type: a.type };
            if (typeof a.productCode === "string") safe.productCode = a.productCode;
            if (typeof a.confirmationId === "string") safe.confirmationId = a.confirmationId;
            if (typeof a.label === "string") safe.label = a.label.slice(0, 160);
            return safe;
        });
}

function formatAgentResponse({
    state,
    success = true,
    status = "complete",
    message,
    code,
    priceChanges,
}) {
    const safeMessage =
        typeof message === "string" && message.trim().length > 0
            ? message.trim()
            : "How can I help you with your coffee order today?";

    const pendingList =
        Array.isArray(state.pendingConfirmations) && state.pendingConfirmations.length > 0
            ? state.pendingConfirmations
            : state.pendingConfirmation
            ? [state.pendingConfirmation]
            : [];

    return {
        success,
        status,
        requestId: state.requestId,
        inputSource: state.inputSource || "text",
        // Keep "reply" for backward compatibility with existing frontend clients
        reply: safeMessage,
        message: safeMessage,
        products: state.products.slice(0, 12),
        cartUpdated: state.cartUpdated,
        cart: state.cart,
        actions: sanitizeActions(state.actions),
        toolExecutions: state.toolExecutions.map((t) => ({
            tool: t.tool,
            status: t.status,
            ...(t.label ? { label: t.label } : {}),
        })),
        requiresConfirmation: pendingList.length > 0,
        confirmation: state.pendingConfirmation || pendingList[0] || null,
        pendingConfirmations: pendingList,
        ...(code ? { code } : {}),
        ...(Array.isArray(priceChanges) && priceChanges.length > 0 ? { priceChanges } : {}),
    };
}

module.exports = {
    ALLOWED_ACTION_TYPES,
    formatAgentResponse,
};
