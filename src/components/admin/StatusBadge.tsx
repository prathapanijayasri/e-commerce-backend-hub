const STATUS_STYLES: Record<string, string> = {
  placed: "bg-info/15 text-info border-info/30",
  confirmed: "bg-info/15 text-info border-info/30",
  preparing: "bg-warning/15 text-warning border-warning/30",
  ready_for_pickup: "bg-sage/20 text-warm-cream border-sage/40",
  completed: "bg-success/15 text-success border-success/30",
  cancelled: "bg-destructive/15 text-destructive border-destructive/30",
  demo_unpaid: "bg-warning/15 text-warning border-warning/30",
  paid: "bg-success/15 text-success border-success/30",
  test_paid: "bg-primary/15 text-primary border-primary/35",
  test_refund_pending: "bg-warning/15 text-warning border-warning/30",
  test_partially_refunded: "bg-info/15 text-info border-info/30",
  test_refunded: "bg-secondary text-warm-cream border-border",
  captured: "bg-primary/15 text-primary border-primary/35",
  authorized: "bg-info/15 text-info border-info/30",
  provider_order_created: "bg-secondary text-warm-cream border-border",
  reconciliation_required: "bg-warning/20 text-warning border-warning/40",
  refund_pending: "bg-warning/15 text-warning border-warning/30",
  partially_refunded: "bg-info/15 text-info border-info/30",
  refunded: "bg-secondary text-warm-cream border-border",
  expired: "bg-secondary text-muted-foreground border-border",
  pending: "bg-secondary text-cream border-border",
  failed: "bg-destructive/15 text-destructive border-destructive/30",
  active: "bg-success/15 text-success border-success/30",
  archived: "bg-secondary text-muted-foreground border-border",
  legacy_unverified: "bg-secondary text-soft-beige border-border",
  legacy_unknown: "bg-secondary text-soft-beige border-border",
  legacy: "bg-secondary text-soft-beige border-border",
};

const LABELS: Record<string, string> = {
  ready_for_pickup: "Ready for pickup",
  demo_unpaid: "Demo (unpaid)",
  test_paid: "Test Mode (simulated)",
  test_refund_pending: "Test refund pending",
  test_partially_refunded: "Test partially refunded",
  test_refunded: "Test refunded",
  provider_order_created: "Pending payment",
  reconciliation_required: "Reconciliation required",
  refund_pending: "Refund pending",
  partially_refunded: "Partially refunded",
  legacy_unverified: "Legacy (unverified)",
  legacy_unknown: "Legacy",
  legacy: "Legacy",
};

const StatusBadge = ({ status }: { status?: string | null }) => {
  const safeStatus = typeof status === "string" && status.trim() ? status.trim() : "legacy_unknown";
  const style = STATUS_STYLES[safeStatus] || "bg-secondary text-cream border-border";
  const label = LABELS[safeStatus] || safeStatus.replace(/_/g, " ");
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border capitalize whitespace-nowrap ${style}`}>
      {label}
    </span>
  );
};

export default StatusBadge;
