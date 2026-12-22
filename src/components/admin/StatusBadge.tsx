const STATUS_STYLES: Record<string, string> = {
  placed: "bg-blue-500/15 text-blue-300 border-blue-400/30",
  confirmed: "bg-indigo-500/15 text-indigo-300 border-indigo-400/30",
  preparing: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  ready_for_pickup: "bg-cyan-500/15 text-cyan-300 border-cyan-400/30",
  completed: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  cancelled: "bg-destructive/15 text-destructive border-destructive/30",
  demo_unpaid: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  paid: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  pending: "bg-secondary text-cream border-border",
  failed: "bg-destructive/15 text-destructive border-destructive/30",
  active: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  archived: "bg-secondary text-muted-foreground border-border",
  legacy_unverified: "bg-purple-500/15 text-purple-300 border-purple-400/30",
  legacy_unknown: "bg-purple-500/15 text-purple-300 border-purple-400/30",
  legacy: "bg-purple-500/15 text-purple-300 border-purple-400/30",
};

const LABELS: Record<string, string> = {
  ready_for_pickup: "Ready for pickup",
  demo_unpaid: "Demo (unpaid)",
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
