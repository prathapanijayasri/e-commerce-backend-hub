import { VoiceStatus as VoiceStatusType } from "@/types/voice";

const STATUS_META: Record<VoiceStatusType, { label: string; tone: string }> = {
  idle: { label: "Ready", tone: "bg-secondary text-cream border-gold/20" },
  requesting_permission: { label: "Requesting mic permission…", tone: "bg-gold/15 text-gold border-gold/40" },
  listening: { label: "Listening… speak now", tone: "bg-destructive/20 text-destructive border-destructive/40" },
  processing: { label: "Thinking…", tone: "bg-gold/15 text-gold border-gold/40" },
  awaiting_confirmation: { label: "Review & confirm", tone: "bg-amber-500/15 text-amber-300 border-amber-400/40" },
  speaking: { label: "Speaking…", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40" },
  success: { label: "Done", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40" },
  error: { label: "Action needed", tone: "bg-destructive/20 text-destructive border-destructive/40" },
  unsupported: { label: "Text mode (browser mic unsupported)", tone: "bg-secondary text-muted-foreground border-border" },
};

interface VoiceStatusProps {
  status: VoiceStatusType;
  error?: string | null;
}

const VoiceStatus = ({ status, error }: VoiceStatusProps) => {
  const meta = STATUS_META[status];

  return (
    <div className="space-y-2 text-center">
      <div className="flex items-center justify-center">
        <span
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-2 text-xs font-medium px-3 py-1 rounded-full border ${meta.tone}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              status === "listening"
                ? "bg-destructive motion-safe:animate-pulse"
                : status === "processing" || status === "speaking"
                ? "bg-gold motion-safe:animate-pulse"
                : status === "success"
                ? "bg-emerald-400"
                : "bg-current opacity-60"
            }`}
          />
          {meta.label}
        </span>
      </div>

      {error && status === "error" && (
        <p role="alert" className="text-xs text-destructive max-w-md mx-auto">
          {error}
        </p>
      )}
    </div>
  );
};

export default VoiceStatus;
