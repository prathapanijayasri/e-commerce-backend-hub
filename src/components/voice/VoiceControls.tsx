import { Mic, MicOff, Send, Square, Trash2, Volume2, VolumeX, RotateCcw } from "lucide-react";
import { VOICE_LOCALE_OPTIONS, VoiceLocale, VoiceStatus } from "@/types/voice";

interface VoiceControlsProps {
  status: VoiceStatus;
  locale: VoiceLocale;
  onLocaleChange: (locale: VoiceLocale) => void;
  draftText: string;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
  onStartListening: () => void;
  onStopListening: () => void;
  onCancelListening: () => void;
  onClearTranscript: () => void;
  speechSupported: boolean;
  ttsSupported: boolean;
  isSpeaking: boolean;
  muted: boolean;
  onToggleMute: () => void;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onStopSpeaking: () => void;
  rate: number;
  onRateChange: (rate: number) => void;
  interimTranscript?: string;
}

const VoiceControls = ({
  status,
  locale,
  onLocaleChange,
  draftText,
  onDraftChange,
  onSubmit,
  onStartListening,
  onStopListening,
  onCancelListening,
  onClearTranscript,
  speechSupported,
  ttsSupported,
  isSpeaking,
  muted,
  onToggleMute,
  autoSpeak,
  onToggleAutoSpeak,
  onStopSpeaking,
  rate,
  onRateChange,
  interimTranscript,
}: VoiceControlsProps) => {
  const isListening = status === "listening" || status === "requesting_permission";
  const isBusy = status === "processing";

  return (
    <div className="space-y-4">
      {/* Primary push-to-talk microphone control */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={isListening ? onStopListening : onStartListening}
            disabled={isBusy || isSpeaking}
            aria-label={isListening ? "Stop voice recording" : "Start voice recording"}
            className={`w-16 h-16 rounded-full flex items-center justify-center transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-gold/60 disabled:opacity-50 ${
              isListening
                ? "bg-destructive text-destructive-foreground motion-safe:animate-pulse scale-105"
                : "bg-gradient-to-r from-gold to-gold-light text-primary-foreground hover:scale-105 gold-glow"
            }`}
          >
            {isListening ? <MicOff size={26} /> : <Mic size={26} />}
          </button>

          {isListening && (
            <button
              type="button"
              onClick={onCancelListening}
              aria-label="Cancel voice recording"
              className="px-3 py-1.5 rounded-full text-xs border border-border bg-secondary text-cream hover:border-destructive/50 inline-flex items-center gap-1"
            >
              <Square size={12} /> Cancel
            </button>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground">
          {!speechSupported
            ? "Voice mic unavailable in this browser — use text input below."
            : isSpeaking
            ? "Mic paused while assistant is speaking."
            : isListening
            ? "Push button to stop recording."
            : "Push to talk (manual activation only)."}
        </p>
      </div>

      {/* Live interim transcript preview (never auto-submitted) */}
      {interimTranscript && (
        <div className="bg-secondary/70 border border-gold/20 rounded-xl px-3 py-2 text-xs text-muted-foreground italic text-left">
          Hearing: "{interimTranscript}"
        </div>
      )}

      {/* Editable text fallback / final transcript editor */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={draftText}
          onChange={(e) => onDraftChange(e.target.value)}
          maxLength={500}
          placeholder="Say or type e.g. 'Two cappuccinos and one espresso'..."
          aria-label="Voice order transcript"
          disabled={isBusy}
          className="flex-1 bg-secondary text-cream placeholder:text-muted-foreground text-sm px-3.5 py-2.5 rounded-xl border border-gold/20 focus:outline-none focus:border-gold/60"
        />
        {draftText && (
          <button
            type="button"
            onClick={onClearTranscript}
            aria-label="Clear transcript"
            className="p-2.5 rounded-xl bg-secondary border border-border text-muted-foreground hover:text-cream"
          >
            <Trash2 size={16} />
          </button>
        )}
        <button
          type="submit"
          disabled={isBusy || !draftText.trim()}
          aria-label="Send voice order"
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold to-gold-light text-primary-foreground font-semibold text-sm disabled:opacity-40 inline-flex items-center gap-1.5"
        >
          <Send size={15} />
        </button>
      </form>

      {/* Locale & Speech synthesis controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-1 border-t border-border/60">
        <label className="inline-flex items-center gap-1.5">
          <span>Lang:</span>
          <select
            aria-label="Speech recognition language"
            value={locale}
            onChange={(e) => onLocaleChange(e.target.value as VoiceLocale)}
            className="bg-secondary text-cream border border-gold/20 rounded-lg px-2 py-1 text-xs focus:outline-none"
          >
            {VOICE_LOCALE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {ttsSupported && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? "Unmute assistant voice" : "Mute assistant voice"}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-secondary border border-border text-cream hover:border-gold/40"
            >
              {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              {muted ? "Muted" : "Sound"}
            </button>

            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSpeak}
                onChange={onToggleAutoSpeak}
                className="accent-gold"
              />
              <span>Auto-speak</span>
            </label>

            <label className="inline-flex items-center gap-1">
              <span>Rate:</span>
              <select
                aria-label="Speaking rate"
                value={String(rate)}
                onChange={(e) => onRateChange(Number(e.target.value))}
                className="bg-secondary text-cream border border-border rounded-lg px-1.5 py-0.5 text-[11px]"
              >
                <option value="0.9">0.9x</option>
                <option value="1">1.0x</option>
                <option value="1.2">1.2x</option>
              </select>
            </label>

            {isSpeaking && (
              <button
                type="button"
                onClick={onStopSpeaking}
                aria-label="Stop speaking"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-destructive/20 text-destructive border border-destructive/30"
              >
                <RotateCcw size={12} /> Stop
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceControls;
