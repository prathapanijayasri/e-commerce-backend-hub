// Frontend and backend are on the same Vercel domain.
// In production, use relative paths (/api/...) so no cross-origin issues.
// Locally, point to the Express backend running on port 5001.
const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

export const API_BASE_URL = import.meta.env.VITE_API_URL ||
  (isLocalhost ? "http://localhost:5001" : "");
