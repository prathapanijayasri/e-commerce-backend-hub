import { Check, Pencil, X } from "lucide-react";
import { VoicePendingConfirmation } from "@/types/voice";

interface VoiceOrderSummaryProps {
  confirmations: VoicePendingConfirmation[];
  busy: boolean;
  onConfirm: () => void;
  onEdit: () => void;
  onCancel: () => void;
}

const VoiceOrderSummary = ({
  confirmations,
  busy,
  onConfirm,
  onEdit,
  onCancel,
}: VoiceOrderSummaryProps) => {
  if (confirmations.length === 0) return null;

  const estimatedTotal = confirmations.reduce(
    (sum, item) => sum + (typeof item.subtotal === "number" ? item.subtotal : 0),
    0
  );
  const hasPrices = confirmations.some((item) => typeof item.unitPrice === "number");

  return (
    <div
      role="region"
      aria-label="Pending voice order confirmation"
      className="bg-amber-500/10 border border-amber-400/40 rounded-xl p-3.5 text-left space-y-2.5"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-amber-300">
          Review before updating your cart
        </p>
        {hasPrices && (
          <span className="text-xs font-semibold text-gold">
            Subtotal: ₹{estimatedTotal}
          </span>
        )}
      </div>

      <ul className="space-y-1.5">
        {confirmations.map((c) => (
          <li
            key={c.confirmationId}
            className="flex items-center justify-between gap-2 text-xs bg-background/40 rounded-lg px-2.5 py-1.5"
          >
            <div>
              <p className="text-cream font-medium">{c.summary}</p>
              <p className="text-[11px] text-muted-foreground">
                {c.available === false ? "Out of stock" : "Available"}
                {typeof c.unitPrice === "number" ? ` · ₹${c.unitPrice} each` : ""}
              </p>
            </div>
            {typeof c.subtotal === "number" && (
              <span className="text-gold font-semibold shrink-0">₹{c.subtotal}</span>
            )}
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy || confirmations.some((c) => c.available === false)}
          className="flex-1 min-w-[100px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-gold to-gold-light text-primary-foreground text-xs font-semibold disabled:opacity-40"
        >
          <Check size={13} /> Confirm
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={busy}
          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-secondary border border-border text-cream text-xs hover:border-gold/40 disabled:opacity-40"
        >
          <Pencil size={12} /> Edit
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-secondary border border-border text-muted-foreground text-xs hover:text-destructive disabled:opacity-40"
        >
          <X size={12} /> Cancel
        </button>
      </div>
    </div>
  );
};

export default VoiceOrderSummary;
