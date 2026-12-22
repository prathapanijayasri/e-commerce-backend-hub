import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { API_BASE_URL } from "@/config";
import { POLLING_INTERVAL_MS, REALTIME_ENABLED } from "@/realtime/realtimeConfig";
import { getOrCreateRealtimeSocket } from "@/realtime/socketClient";
import {
  OrderStatusUpdatedEvent,
  OrderTrackingSnapshot,
  RealtimeConnectionState,
  SubscriptionAck,
} from "@/realtime/realtimeTypes";

const TERMINAL_STATUSES = new Set(["completed", "cancelled", "legacy_unknown"]);

const STATUS_MESSAGES: Record<string, string> = {
  confirmed: "Your order has been confirmed.",
  preparing: "Your coffee is being prepared.",
  ready_for_pickup: "Your order is ready for pickup!",
  completed: "Your order has been completed.",
  cancelled: "Your order has been cancelled.",
};

function getAccountScope(): string {
  if (typeof window === "undefined") return "guest";
  return localStorage.getItem("sip_and_soothe_user_id") || "session";
}

export async function fetchOrderTracking(orderId: string): Promise<OrderTrackingSnapshot> {
  const token = localStorage.getItem("token");
  if (!token) {
    const err = new Error("Authentication required.") as Error & { status?: number };
    err.status = 401;
    throw err;
  }

  const res = await fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(orderId)}/tracking`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json().catch(() => ({}))) as OrderTrackingSnapshot & { message?: string };
  if (!res.ok) {
    const err = new Error(data.message || "Unable to load order tracking.") as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data;
}

export function useOrderTracking(orderId: string | undefined) {
  const accountScope = getAccountScope();
  const queryClient = useQueryClient();
  const queryKey = ["order-tracking", accountScope, orderId || ""];

  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>(
    REALTIME_ENABLED ? "connecting" : "polling"
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const notifiedVersionRef = useRef<number | null>(null);
  const hasLoadedInitialRef = useRef(false);

  const query = useQuery<OrderTrackingSnapshot, Error>({
    queryKey,
    queryFn: async () => {
      const snap = await fetchOrderTracking(orderId!);
      setLastSyncedAt(new Date().toISOString());
      if (!hasLoadedInitialRef.current) {
        hasLoadedInitialRef.current = true;
        notifiedVersionRef.current = snap.statusVersion;
      }
      // Prevent a slow REST snapshot from regressing a newer live Socket.IO event
      const cached = queryClient.getQueryData<OrderTrackingSnapshot>(queryKey);
      if (cached && cached.statusVersion > snap.statusVersion) {
        return cached;
      }
      return snap;
    },
    enabled: Boolean(orderId && typeof window !== "undefined" && localStorage.getItem("token")),
    staleTime: 10_000,
    retry: (count, err) => {
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403 || status === 404) return false;
      return count < 1;
    },
    refetchOnWindowFocus: false,
  });

  const isTerminal = Boolean(query.data && (!query.data.trackingAvailable || TERMINAL_STATUSES.has(query.data.status)));
  const isUnauthorized = (query.error as { status?: number } | null)?.status === 401 ||
    (query.error as { status?: number } | null)?.status === 403;

  const notifyStatusChange = useCallback((status: string, version: number) => {
    if (!hasLoadedInitialRef.current) return;
    if (notifiedVersionRef.current !== null && version <= notifiedVersionRef.current) return;
    notifiedVersionRef.current = version;
    const message = STATUS_MESSAGES[status];
    if (message) toast.info(message);
  }, []);

  const applyRealtimeEvent = useCallback(
    (event: OrderStatusUpdatedEvent) => {
      if (!event || event.orderId !== orderId) return;

      queryClient.setQueryData<OrderTrackingSnapshot>(queryKey, (current) => {
        if (!current) return current;
        // Reject stale or duplicate events using monotonic statusVersion
        if (event.statusVersion <= current.statusVersion) return current;

        // If a version gap is detected, refetch authoritative REST snapshot
        if (event.statusVersion > current.statusVersion + 1) {
          void queryClient.invalidateQueries({ queryKey });
        }

        const existsInHistory = current.statusHistory.some(
          (h) => h.status === event.status && h.timestamp === event.occurredAt
        );
        const nextHistory = existsInHistory
          ? current.statusHistory
          : [...current.statusHistory, { status: event.status, timestamp: event.occurredAt }];

        notifyStatusChange(event.status, event.statusVersion);
        setLastSyncedAt(new Date().toISOString());

        return {
          ...current,
          status: event.status,
          statusVersion: event.statusVersion,
          statusHistory: nextHistory,
          updatedAt: event.occurredAt,
        };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [orderId, notifyStatusChange, queryClient]
  );

  // Socket.IO lifecycle + private room subscription
  useEffect(() => {
    if (!orderId || isTerminal || isUnauthorized) return;
    const token = localStorage.getItem("token");
    if (!token) {
      setConnectionState("unauthorized");
      return;
    }

    if (!REALTIME_ENABLED) {
      setConnectionState("polling");
      return;
    }

    let cancelled = false;
    let activeSocket: Awaited<ReturnType<typeof getOrCreateRealtimeSocket>> = null;

    const subscribe = (sock: NonNullable<typeof activeSocket>) => {
      sock.emit("order:subscribe", { orderId }, (ack?: SubscriptionAck) => {
        if (cancelled) return;
        if (ack?.ok && ack.snapshot) {
          setConnectionState("connected");
          setLastSyncedAt(new Date().toISOString());
          queryClient.setQueryData<OrderTrackingSnapshot>(queryKey, (prev) => {
            if (!prev || ack.snapshot!.statusVersion >= prev.statusVersion) {
              return ack.snapshot!;
            }
            return prev;
          });
        } else if (ack?.code === "AUTH_REQUIRED" || ack?.code === "INVALID_TOKEN") {
          setConnectionState("unauthorized");
        } else {
          setConnectionState("polling");
        }
      });
    };

    const onConnect = () => {
      if (activeSocket) subscribe(activeSocket);
    };
    const onDisconnect = () => {
      if (!cancelled) setConnectionState("reconnecting");
    };
    const onConnectError = () => {
      if (!cancelled) setConnectionState("polling");
    };
    const onAuthExpired = () => {
      if (!cancelled) setConnectionState("unauthorized");
    };
    const onStatusUpdated = (event: OrderStatusUpdatedEvent) => {
      if (!cancelled) applyRealtimeEvent(event);
    };

    void getOrCreateRealtimeSocket(token).then((socket) => {
      if (cancelled || !socket) {
        if (!cancelled) setConnectionState("polling");
        return;
      }
      activeSocket = socket;
      socket.on("connect", onConnect);
      socket.on("disconnect", onDisconnect);
      socket.on("connect_error", onConnectError);
      socket.on("auth:expired", onAuthExpired);
      socket.on("order:status_updated", onStatusUpdated);

      if (socket.connected) {
        subscribe(socket);
      } else {
        setConnectionState("connecting");
      }
    });

    return () => {
      cancelled = true;
      if (activeSocket) {
        activeSocket.off("connect", onConnect);
        activeSocket.off("disconnect", onDisconnect);
        activeSocket.off("connect_error", onConnectError);
        activeSocket.off("auth:expired", onAuthExpired);
        activeSocket.off("order:status_updated", onStatusUpdated);
        activeSocket.emit("order:unsubscribe", { orderId });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, isTerminal, isUnauthorized, applyRealtimeEvent]);

  // Authenticated REST polling fallback when socket is disabled or reconnecting
  useEffect(() => {
    if (!orderId || isTerminal || isUnauthorized) return;
    if (connectionState === "connected") return;

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void query.refetch();
    }, POLLING_INTERVAL_MS);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId, isTerminal, isUnauthorized, connectionState]);

  return {
    ...query,
    connectionState: isUnauthorized
      ? ("unauthorized" as RealtimeConnectionState)
      : isTerminal
      ? ("disconnected" as RealtimeConnectionState)
      : connectionState,
    lastSyncedAt,
    isTerminal,
  };
}
