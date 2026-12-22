export type OrderTrackingStatus =
  | "placed"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "completed"
  | "cancelled"
  | "legacy_unknown";

export type RealtimeConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "polling"
  | "unauthorized"
  | "error";

export interface TrackingHistoryEntry {
  status: string;
  timestamp: string | null;
}

export interface TrackingOrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface OrderTrackingSnapshot {
  orderId: string;
  orderNumber: string;
  status: OrderTrackingStatus;
  statusVersion: number;
  paymentStatus: string;
  trackingAvailable: boolean;
  isLegacyOrder: boolean;
  message?: string;
  items: TrackingOrderItem[];
  total: number;
  currency: string;
  statusHistory: TrackingHistoryEntry[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface OrderStatusUpdatedEvent {
  eventId: string;
  eventType: "order:status_updated";
  orderId: string;
  orderNumber: string;
  previousStatus: string | null;
  status: OrderTrackingStatus;
  statusVersion: number;
  occurredAt: string;
}

export interface SubscriptionAck {
  ok: boolean;
  code?: string;
  message?: string;
  snapshot?: OrderTrackingSnapshot;
}
