const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
const defaultPort = "5001";

export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (isLocalhost
    ? `http://localhost:${defaultPort}`
    : `${window.location.protocol}//${window.location.hostname}:${defaultPort}`);
