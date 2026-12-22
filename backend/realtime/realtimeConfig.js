const { getCorsOrigins } = require("../config/env");

function getRealtimeConfig() {
    const enabledEnv = String(process.env.REALTIME_ENABLED ?? "true").trim().toLowerCase();
    const isVercelServerless = Boolean(process.env.VERCEL);
    const enabled = !isVercelServerless && enabledEnv !== "false" && enabledEnv !== "0";

    const maxSubsPerMinute = Math.min(
        Math.max(Number.parseInt(process.env.REALTIME_MAX_SUBS_PER_MIN || "30", 10) || 30, 5),
        200
    );
    const revalidateIntervalMs = Math.min(
        Math.max(Number.parseInt(process.env.REALTIME_REVALIDATE_MS || "60000", 10) || 60000, 10000),
        300000
    );

    return {
        enabled,
        corsOrigins: getCorsOrigins(),
        maxHttpBufferSize: 16 * 1024,
        maxSubsPerMinute,
        revalidateIntervalMs,
    };
}

module.exports = {
    getRealtimeConfig,
};
