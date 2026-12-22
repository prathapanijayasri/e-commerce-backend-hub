const { AppError } = require("../../middleware/errorHandler");

const DEFAULT_TIMEZONE = "Asia/Kolkata";
const MAX_RANGE_DAYS = 366;
const SUPPORTED_PRESETS = Object.freeze([
    "today",
    "yesterday",
    "last_7d",
    "last_30d",
    "this_week",
    "previous_week",
    "this_month",
    "previous_month",
    "custom",
]);

function validateTimezone(tz) {
    const candidate = String(tz || DEFAULT_TIMEZONE).trim() || DEFAULT_TIMEZONE;
    try {
        // Throws RangeError on invalid IANA timezone identifiers
        new Intl.DateTimeFormat("en-US", { timeZone: candidate });
        return candidate;
    } catch {
        throw new AppError(400, `Unsupported timezone: ${candidate}`, "INVALID_TIMEZONE");
    }
}

/**
 * Computes the UTC offset in milliseconds for a given UTC timestamp and IANA timezone.
 */
function getTimezoneOffsetMs(utcDate, timeZone) {
    const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
    });
    const parts = formatter.formatToParts(utcDate);
    const map = {};
    for (const part of parts) {
        if (part.type !== "literal") map[part.type] = Number(part.value);
    }
    const asUtc = Date.UTC(
        map.year,
        map.month - 1,
        map.day,
        map.hour === 24 ? 0 : map.hour,
        map.minute,
        map.second
    );
    return asUtc - utcDate.getTime();
}

/**
 * Returns YYYY-MM-DD in the requested IANA timezone.
 */
function formatLocalDateKey(utcDate, timeZone = DEFAULT_TIMEZONE) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(utcDate);
}

/**
 * Converts a local calendar date (YYYY-MM-DD) in `timeZone` to the UTC Date
 * representing 00:00:00.000 local time.
 */
function localMidnightToUtc(dateStr, timeZone = DEFAULT_TIMEZONE) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || "").trim());
    if (!match) {
        throw new AppError(400, `Invalid date format "${dateStr}". Expected YYYY-MM-DD.`, "INVALID_DATE");
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const naiveUtc = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
        naiveUtc.getUTCFullYear() !== year ||
        naiveUtc.getUTCMonth() !== month - 1 ||
        naiveUtc.getUTCDate() !== day
    ) {
        throw new AppError(400, `Invalid calendar date "${dateStr}".`, "INVALID_DATE");
    }
    const offset = getTimezoneOffsetMs(naiveUtc, timeZone);
    return new Date(naiveUtc.getTime() - offset);
}

function addLocalDays(dateStr, days) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
}

function getDayOfWeekUtc(dateStr) {
    // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Resolves inclusive start and exclusive end UTC boundaries for analytics queries.
 * Week start is explicitly Monday.
 */
function resolveAnalyticsDateRange({
    preset = "last_30d",
    startDate,
    endDate,
    timezone = DEFAULT_TIMEZONE,
    now = new Date(),
} = {}) {
    const tz = validateTimezone(timezone);
    const normalizedPreset = String(preset || "last_30d").trim().toLowerCase();

    // Alias compatibility with existing Phase 6 presets
    const aliasMap = {
        "7d": "last_7d",
        "30d": "last_30d",
        today: "today",
        yesterday: "yesterday",
        last_7d: "last_7d",
        last_30d: "last_30d",
        this_week: "this_week",
        previous_week: "previous_week",
        this_month: "this_month",
        previous_month: "previous_month",
        custom: "custom",
    };

    const resolvedPreset = aliasMap[normalizedPreset];
    if (!resolvedPreset) {
        throw new AppError(
            400,
            `Unsupported date range preset "${preset}".`,
            "INVALID_DATE_RANGE"
        );
    }

    const todayKey = formatLocalDateKey(now, tz);
    let startKey;
    let endExclusiveKey;
    let isPartialPeriod = false;

    if (resolvedPreset === "custom" || startDate || endDate) {
        if (!startDate || !endDate) {
            throw new AppError(400, "Custom date range requires both startDate and endDate.", "INVALID_DATE_RANGE");
        }
        startKey = String(startDate).trim().slice(0, 10);
        const endInclusiveKey = String(endDate).trim().slice(0, 10);
        // Validate both calendar dates
        const sUtc = localMidnightToUtc(startKey, tz);
        const eIncUtc = localMidnightToUtc(endInclusiveKey, tz);
        if (sUtc > eIncUtc) {
            throw new AppError(400, "startDate must be on or before endDate.", "INVALID_DATE_RANGE");
        }
        endExclusiveKey = addLocalDays(endInclusiveKey, 1);
    } else if (resolvedPreset === "today") {
        startKey = todayKey;
        endExclusiveKey = addLocalDays(todayKey, 1);
        isPartialPeriod = true;
    } else if (resolvedPreset === "yesterday") {
        startKey = addLocalDays(todayKey, -1);
        endExclusiveKey = todayKey;
    } else if (resolvedPreset === "last_7d") {
        startKey = addLocalDays(todayKey, -6);
        endExclusiveKey = addLocalDays(todayKey, 1);
    } else if (resolvedPreset === "last_30d") {
        startKey = addLocalDays(todayKey, -29);
        endExclusiveKey = addLocalDays(todayKey, 1);
    } else if (resolvedPreset === "this_week") {
        const dow = getDayOfWeekUtc(todayKey);
        const diffFromMonday = dow === 0 ? 6 : dow - 1;
        startKey = addLocalDays(todayKey, -diffFromMonday);
        endExclusiveKey = addLocalDays(todayKey, 1);
        isPartialPeriod = diffFromMonday < 6;
    } else if (resolvedPreset === "previous_week") {
        const dow = getDayOfWeekUtc(todayKey);
        const diffFromMonday = dow === 0 ? 6 : dow - 1;
        const thisMonday = addLocalDays(todayKey, -diffFromMonday);
        startKey = addLocalDays(thisMonday, -7);
        endExclusiveKey = thisMonday;
    } else if (resolvedPreset === "this_month") {
        const [y, m] = todayKey.split("-");
        startKey = `${y}-${m}-01`;
        endExclusiveKey = addLocalDays(todayKey, 1);
        isPartialPeriod = true;
    } else if (resolvedPreset === "previous_month") {
        const [y, m] = todayKey.split("-").map(Number);
        const prevMonthDate = new Date(Date.UTC(y, m - 2, 1));
        const thisMonthDate = new Date(Date.UTC(y, m - 1, 1));
        startKey = prevMonthDate.toISOString().slice(0, 10);
        endExclusiveKey = thisMonthDate.toISOString().slice(0, 10);
    }

    const start = localMidnightToUtc(startKey, tz);
    const endExclusive = localMidnightToUtc(endExclusiveKey, tz);
    const spanDays = Math.round((endExclusive.getTime() - start.getTime()) / 86400000);

    if (spanDays <= 0) {
        throw new AppError(400, "Date range must span at least one day.", "INVALID_DATE_RANGE");
    }
    if (spanDays > MAX_RANGE_DAYS) {
        throw new AppError(
            400,
            `Date range cannot exceed ${MAX_RANGE_DAYS} days (requested ${spanDays}).`,
            "DATE_RANGE_TOO_LARGE"
        );
    }

    const endInclusiveKey = addLocalDays(endExclusiveKey, -1);

    return {
        preset: resolvedPreset,
        timezone: tz,
        weekStart: "Monday",
        startKey,
        endInclusiveKey,
        endExclusiveKey,
        start,
        endExclusive,
        days: spanDays,
        isPartialPeriod,
        defaultApplied: !preset && !startDate && !endDate,
    };
}

/**
 * Generates an ordered list of bucket keys (YYYY-MM-DD, YYYY-Www, or YYYY-MM)
 * so time-series charts can distinguish zero-activity buckets cleanly.
 */
function generateDateBuckets(range, granularity = "daily") {
    const buckets = [];
    let cursor = range.startKey;
    const seen = new Set();

    while (cursor < range.endExclusiveKey) {
        let key = cursor;
        if (granularity === "monthly") {
            key = cursor.slice(0, 7);
        } else if (granularity === "weekly") {
            const dow = getDayOfWeekUtc(cursor);
            const diffFromMonday = dow === 0 ? 6 : dow - 1;
            key = addLocalDays(cursor, -diffFromMonday);
        }
        if (!seen.has(key)) {
            seen.add(key);
            buckets.push(key);
        }
        cursor = addLocalDays(cursor, 1);
    }
    return buckets;
}

module.exports = {
    DEFAULT_TIMEZONE,
    MAX_RANGE_DAYS,
    SUPPORTED_PRESETS,
    validateTimezone,
    formatLocalDateKey,
    localMidnightToUtc,
    addLocalDays,
    resolveAnalyticsDateRange,
    generateDateBuckets,
};
