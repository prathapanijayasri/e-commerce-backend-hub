const AdminAuditLog = require("../../models/AdminAuditLog");

const SENSITIVE_KEY_PATTERN = /(password|hash|token|jwt|secret|apikey|api_key|authorization|cookie)/i;

function sanitizeForAudit(value, depth = 0) {
    if (value === null || value === undefined || depth > 4) return value ?? null;
    if (Array.isArray(value)) {
        return value.slice(0, 25).map((item) => sanitizeForAudit(item, depth + 1));
    }
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "object") {
        const clean = {};
        for (const [k, v] of Object.entries(value)) {
            if (SENSITIVE_KEY_PATTERN.test(k)) continue;
            if (k === "__v") continue;
            clean[k] = sanitizeForAudit(v, depth + 1);
        }
        return clean;
    }
    if (typeof value === "string") {
        return value.slice(0, 300);
    }
    return value;
}

async function recordAuditLog({
    administratorId,
    action,
    entityType,
    entityId,
    before = null,
    after = null,
    reason = "",
    requestId = "",
    session = null,
}) {
    const payload = {
        administratorId,
        action: String(action).slice(0, 80),
        entityType,
        entityId: String(entityId).slice(0, 128),
        before: sanitizeForAudit(before),
        after: sanitizeForAudit(after),
        reason: String(reason || "").slice(0, 300),
        requestId: String(requestId || "").slice(0, 128),
    };

    if (session) {
        await AdminAuditLog.create([payload], { session });
    } else {
        await AdminAuditLog.create(payload);
    }
}

async function listAuditLogs({ action, entityType, search, startDate, endDate, page = 1, limit = 20 } = {}) {
    const filter = {};
    if (action) filter.action = String(action).trim().slice(0, 80);
    if (entityType) filter.entityType = String(entityType).trim();
    if (search) {
        const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$or = [
            { entityId: new RegExp(safe, "i") },
            { action: new RegExp(safe, "i") },
            { reason: new RegExp(safe, "i") },
        ];
    }
    if (startDate || endDate) {
        filter.createdAt = {};
        if (startDate) filter.createdAt.$gte = new Date(startDate);
        if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const boundedLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const boundedPage = Math.max(Number(page) || 1, 1);
    const skip = (boundedPage - 1) * boundedLimit;

    const [items, total] = await Promise.all([
        AdminAuditLog.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(boundedLimit)
            .populate("administratorId", "name email")
            .lean(),
        AdminAuditLog.countDocuments(filter),
    ]);

    return {
        items: items.map((doc) => ({
            _id: doc._id.toString(),
            administrator: doc.administratorId
                ? { id: doc.administratorId._id?.toString(), name: doc.administratorId.name, email: doc.administratorId.email }
                : null,
            action: doc.action,
            entityType: doc.entityType,
            entityId: doc.entityId,
            before: doc.before,
            after: doc.after,
            reason: doc.reason,
            requestId: doc.requestId,
            createdAt: doc.createdAt,
        })),
        pagination: {
            page: boundedPage,
            limit: boundedLimit,
            total,
            totalPages: Math.max(Math.ceil(total / boundedLimit), 1),
        },
    };
}

module.exports = {
    sanitizeForAudit,
    recordAuditLog,
    listAuditLogs,
};
