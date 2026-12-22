import { Wifi, RefreshCw, Radio, WifiOff, ShieldAlert } from "lucide-react";
import { RealtimeConnectionState } from "@/realtime/realtimeTypes";

const STATE_META: Record<
  RealtimeConnectionState,
  { label: string; tone: string; Icon: typeof Wifi }
> = {
  connected: { label: "Live updates connected", tone: "text-emerald-300 border-emerald-400/30 bg-emerald-500/10", Icon: Wifi },
  connecting: { label: "Connecting…", tone: "text-gold border-gold/30 bg-gold/10", Icon: RefreshCw },
  reconnecting: { label: "Reconnecting…", tone: "text-amber-300 border-amber-400/30 bg-amber-500/10", Icon: RefreshCw },
  polling: { label: "Checking for updates", tone: "text-blue-300 border-blue-400/30 bg-blue-500/10", Icon: Radio },
  disconnected: { label: "Tracking finished", tone: "text-muted-foreground border-border bg-secondary", Icon: WifiOff },
  unauthorized: { label: "Session expired — please sign in", tone: "text-destructive border-destructive/30 bg-destructive/10", Icon: ShieldAlert },
  error: { label: "Connection unavailable", tone: "text-destructive border-destructive/30 bg-destructive/10", Icon: WifiOff },
};

interface TrackingConnectionStatusProps {
  state: RealtimeConnectionState;
  lastSyncedAt: string | null;
}

const TrackingConnectionStatus = ({ state, lastSyncedAt }: TrackingConnectionStatusProps) => {
  const { label, tone, Icon } = STATE_META[state] || STATE_META.error;
  const spinning = state === "connecting" || state === "reconnecting";

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border ${tone}`}
      >
        <Icon size={13} className={spinning ? "motion-safe:animate-spin" : ""} />
        {label}
      </span>
      {lastSyncedAt && (
        <span className="text-[11px] text-muted-foreground">
          Last updated at {new Date(lastSyncedAt).toLocaleTimeString()}
        </span>
      )}
    </div>
  );
};

export default TrackingConnectionStatus;
