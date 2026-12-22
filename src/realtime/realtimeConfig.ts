import { API_BASE_URL } from "@/config";

const isLocalhost =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

const enabledFlag = String(import.meta.env.VITE_REALTIME_ENABLED ?? "").trim().toLowerCase();

/**
 * Enable Socket.IO on localhost by default, or in production ONLY when
 * explicitly enabled (since Vercel serverless functions do not host persistent sockets).
 */
export const REALTIME_ENABLED: boolean =
  enabledFlag === "false" || enabledFlag === "0"
    ? false
    : enabledFlag === "true" || enabledFlag === "1"
    ? true
    : isLocalhost;

export const SOCKET_URL: string =
  import.meta.env.VITE_SOCKET_URL || API_BASE_URL || (isLocalhost ? "http://localhost:5001" : "");

export const POLLING_INTERVAL_MS = 12_000;
