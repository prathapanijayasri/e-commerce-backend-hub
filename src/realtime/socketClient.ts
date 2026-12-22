import type { Socket } from "socket.io-client";
import { REALTIME_ENABLED, SOCKET_URL } from "./realtimeConfig";

let sharedSocket: Socket | null = null;
let sharedToken: string | null = null;
let pendingConnect: Promise<Socket | null> | null = null;
let socketEpoch = 0;

/**
 * Dynamically imports socket.io-client so the main storefront bundle stays lean.
 * JWT is sent ONLY inside handshake.auth.token (never URL query params).
 * Uses socketEpoch so logout/account-switch during dynamic import aborts cleanly.
 */
export async function getOrCreateRealtimeSocket(token: string): Promise<Socket | null> {
  if (!REALTIME_ENABLED || !SOCKET_URL || !token) return null;

  if (sharedSocket && sharedToken === token) {
    return sharedSocket;
  }

  if (pendingConnect && sharedToken === token) {
    return pendingConnect;
  }

  disconnectRealtimeSocket();

  socketEpoch += 1;
  const capturedEpoch = socketEpoch;
  sharedToken = token;

  pendingConnect = import("socket.io-client")
    .then(({ io }) => {
      if (capturedEpoch !== socketEpoch || localStorage.getItem("token") !== token) {
        return null;
      }
      const sock = io(SOCKET_URL, {
        auth: { token },
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: 6,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 15000,
        randomizationFactor: 0.4,
        transports: ["websocket", "polling"],
      });
      sharedSocket = sock;
      return sock;
    })
    .catch(() => null)
    .finally(() => {
      if (capturedEpoch === socketEpoch) {
        pendingConnect = null;
      }
    });

  return pendingConnect;
}

export function disconnectRealtimeSocket(): void {
  socketEpoch += 1;
  pendingConnect = null;
  if (sharedSocket) {
    try {
      sharedSocket.removeAllListeners();
      sharedSocket.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    sharedSocket = null;
  }
  sharedToken = null;
}
