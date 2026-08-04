const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";

// In production, VITE_API_URL must be set to your deployed backend URL.
// Locally it falls back to localhost:5001.
export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (isLocalhost ? "http://localhost:5001" : "");
