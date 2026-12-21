import { Volume2, RotateCcw } from "lucide-react";
import { VoiceMessage } from "@/types/voice";

interface VoiceTranscriptProps {
  messages: VoiceMessage[];
  ttsSupported: boolean;
  muted: boolean;
  onReplay: (text: string) => void;
  onRetry: (text: string) => void;
}

const VoiceTranscript = ({
  messages,
  ttsSupported,
  muted,
  onReplay,
  onRetry,
}: VoiceTranscriptProps) => {
  return (
    <div
      className="max-h-56 overflow-y-auto space-y-2.5 pr-1 text-left"
      aria-label="Voice conversation transcript"
    >
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
        >
          <div
            className={`max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
              msg.role === "user"
                ? "bg-gold/20 text-cream border border-gold/30"
                : msg.isError
                ? "bg-destructive/15 text-destructive border border-destructive/30"
                : "bg-secondary text-cream border border-border"
            }`}
          >
            {msg.isFallback && (
              <span className="block text-[10px] uppercase tracking-wider text-gold mb-1">
                Offline menu match
              </span>
            )}
            <p>{msg.content}</p>

            {msg.products && msg.products.length > 0 && (
              <div className="mt-2 grid grid-cols-1 gap-1.5">
                {msg.products.slice(0, 3).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 bg-background/40 rounded-lg px-2 py-1 text-[11px]"
                  >
                    <span className="text-cream truncate">{p.name}</span>
                    <span className="text-gold font-semibold shrink-0">₹{p.price}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-1.5 flex items-center gap-2">
              {msg.role === "assistant" && !msg.isError && ttsSupported && !muted && !msg.isPrivate && (
                <button
                  type="button"
                  onClick={() => onReplay(msg.content)}
                  aria-label="Replay assistant response"
                  className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-gold"
                >
                  <Volume2 size={11} /> Replay
                </button>
              )}
              {msg.isError && msg.retryText && (
                <button
                  type="button"
                  onClick={() => onRetry(msg.retryText!)}
                  className="inline-flex items-center gap-1 text-[10px] text-gold hover:underline"
                >
                  <RotateCcw size={11} /> Retry
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default VoiceTranscript;
