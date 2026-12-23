import { Sparkles, RotateCcw } from "lucide-react";
import { Product } from "@/types/product";
import { useVoiceConversation } from "@/hooks/useVoiceConversation";
import VoiceStatus from "./VoiceStatus";
import VoiceControls from "./VoiceControls";
import VoiceTranscript from "./VoiceTranscript";
import VoiceOrderSummary from "./VoiceOrderSummary";

interface VoiceAssistantProps {
  products?: Product[];
}

const VoiceAssistant = ({ products = [] }: VoiceAssistantProps) => {
  const voice = useVoiceConversation(products);

  return (
    <div className="surface-card p-5 sm:p-6 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="text-left">
          <h3 className="font-serif text-xl font-semibold text-primary flex items-center gap-2">
            <Sparkles size={18} aria-hidden="true" /> Voice Barista
          </h3>
          <p className="text-muted-foreground text-xs mt-0.5">
            Try: <span className="text-warm-cream italic">&ldquo;Two cappuccinos and one espresso&rdquo;</span>
          </p>
        </div>
        <button
          type="button"
          onClick={voice.resetConversation}
          aria-label="Reset voice conversation"
          className="p-1.5 rounded-lg text-muted-foreground hover:text-warm-cream hover:bg-secondary transition-colors"
          title="Reset conversation"
        >
          <RotateCcw size={15} aria-hidden="true" />
        </button>
      </div>

      <VoiceStatus status={voice.status} error={voice.lastError} />

      <VoiceTranscript
        messages={voice.messages}
        ttsSupported={voice.synthesis.supported}
        muted={voice.synthesis.muted}
        onReplay={(text) => voice.synthesis.speak(text)}
        onRetry={(text) => void voice.sendText(text)}
      />

      <VoiceOrderSummary
        confirmations={voice.pendingConfirmations}
        busy={voice.status === "processing"}
        onConfirm={() => void voice.confirmPending()}
        onEdit={voice.editPending}
        onCancel={() => void voice.cancelPending()}
      />

      <VoiceControls
        status={voice.status}
        locale={voice.locale}
        onLocaleChange={voice.setLocale}
        draftText={voice.draftText}
        onDraftChange={voice.setDraftText}
        onSubmit={() => void voice.sendText(voice.draftText)}
        onStartListening={voice.recognition.start}
        onStopListening={voice.recognition.stop}
        onCancelListening={voice.recognition.cancel}
        onClearTranscript={() => {
          voice.setDraftText("");
          voice.recognition.clearTranscript();
        }}
        speechSupported={voice.recognition.supported}
        ttsSupported={voice.synthesis.supported}
        isSpeaking={voice.synthesis.isSpeaking}
        muted={voice.synthesis.muted}
        onToggleMute={() => {
          if (!voice.synthesis.muted) voice.synthesis.stop();
          voice.synthesis.setMuted((m) => !m);
        }}
        autoSpeak={voice.synthesis.autoSpeak}
        onToggleAutoSpeak={() => voice.synthesis.setAutoSpeak((v) => !v)}
        onStopSpeaking={voice.synthesis.stop}
        rate={voice.synthesis.rate}
        onRateChange={voice.synthesis.setRate}
        interimTranscript={voice.recognition.interimTranscript}
      />

      <p className="text-[10px] text-muted-foreground/80 leading-snug text-center">
        No audio is stored on our servers. Browser speech recognition/synthesis may use your
        browser vendor's remote services. Voice cart changes always require your confirmation.
      </p>
    </div>
  );
};

export default VoiceAssistant;
