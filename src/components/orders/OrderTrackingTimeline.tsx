import { CheckCircle2, Clock, Coffee, PackageCheck, ShoppingBag, XCircle } from "lucide-react";
import { OrderTrackingStatus, TrackingHistoryEntry } from "@/realtime/realtimeTypes";

const STAGES: Array<{ key: OrderTrackingStatus; label: string; Icon: typeof ShoppingBag }> = [
  { key: "placed", label: "Order Placed", Icon: ShoppingBag },
  { key: "confirmed", label: "Order Confirmed", Icon: CheckCircle2 },
  { key: "preparing", label: "Preparing Your Coffee", Icon: Coffee },
  { key: "ready_for_pickup", label: "Ready for Pickup", Icon: PackageCheck },
  { key: "completed", label: "Order Completed", Icon: CheckCircle2 },
];

interface OrderTrackingTimelineProps {
  status: OrderTrackingStatus;
  history: TrackingHistoryEntry[];
}

const OrderTrackingTimeline = ({ status, history }: OrderTrackingTimelineProps) => {
  const timestampByStage = new Map<string, string>();
  for (const h of history) {
    if (h.status && h.timestamp && !timestampByStage.has(h.status)) {
      timestampByStage.set(h.status, h.timestamp);
    }
  }

  const isCancelled = status === "cancelled";
  const currentIdx = isCancelled
    ? STAGES.findIndex((s) => s.key === history[history.length - 2]?.status)
    : STAGES.findIndex((s) => s.key === status);

  return (
    <div className="space-y-4">
      <ol className="space-y-3" aria-label="Order progress timeline">
        {STAGES.map((stage, idx) => {
          const ts = timestampByStage.get(stage.key);
          const isCompleted = !isCancelled && currentIdx >= 0 && idx < currentIdx;
          const isCurrent = !isCancelled && idx === currentIdx;
          const reachedBeforeCancel = isCancelled && Boolean(ts);
          const Icon = stage.Icon;

          return (
            <li
              key={stage.key}
              className={`flex items-start gap-3 p-3 rounded-xl border transition-colors motion-reduce:transition-none ${
                isCurrent
                  ? "bg-primary/15 border-primary/50 text-foreground"
                  : isCompleted || reachedBeforeCancel
                  ? "bg-success/10 border-success/35 text-foreground"
                  : "bg-secondary/40 border-border text-muted-foreground"
              }`}
            >
              <div
                className={`mt-0.5 shrink-0 ${
                  isCurrent
                    ? "text-primary"
                    : isCompleted || reachedBeforeCancel
                    ? "text-success"
                    : "text-muted-foreground/70"
                }`}
              >
                {isCompleted || isCurrent || reachedBeforeCancel ? <Icon size={18} aria-hidden="true" /> : <Clock size={18} aria-hidden="true" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{stage.label}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {ts
                    ? new Date(ts).toLocaleString()
                    : isCurrent
                    ? "In progress"
                    : isCompleted
                    ? "Completed — time unavailable"
                    : isCancelled
                    ? "Not reached"
                    : "Pending"}
                </p>
              </div>
              {isCurrent && (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary text-primary-foreground">
                  Current
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {isCancelled && (
        <div role="alert" className="flex items-start gap-3 p-4 rounded-xl bg-destructive/15 border border-destructive/40 text-destructive">
          <XCircle size={20} className="shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold">Order Cancelled</p>
            <p className="text-xs opacity-90 mt-0.5">
              {timestampByStage.get("cancelled")
                ? `Cancelled at ${new Date(timestampByStage.get("cancelled")!).toLocaleString()}.`
                : "This order has been cancelled."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderTrackingTimeline;
