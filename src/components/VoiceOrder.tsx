import { useState, useRef, useCallback, useEffect } from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { Product } from "@/types/product";
import { parseVoiceOrders } from "@/lib/voiceOrderParser";
import { toast } from "sonner";

interface VoiceOrderProps {
  products?: Product[];
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const VoiceOrder = ({ products = [] }: VoiceOrderProps) => {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [lastOrders, setLastOrders] = useState<string[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const lastTranscriptRef = useRef("");
  const { addItem } = useCart();

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  const startListening = useCallback(() => {
    const speechWindow = window as WindowWithSpeechRecognition;
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      toast.error("Voice ordering is not supported in this browser. Try Chrome.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-IN";

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let result = "";
      for (let i = 0; i < event.results.length; i++) {
        result += event.results[i][0].transcript;
      }
      setTranscript(result);
      lastTranscriptRef.current = result;
    };

    recognition.onend = () => {
      setListening(false);
      const finalTranscript = lastTranscriptRef.current.trim();
      if (!finalTranscript) return;

      if (products.length === 0) {
        toast.info("Menu is still loading. Please try again in a moment.");
        return;
      }

      const { orders, rejected } = parseVoiceOrders(finalTranscript, products);

      if (rejected.length > 0) {
        rejected.forEach((r) => toast.error(r.reason));
      }

      if (orders.length > 0) {
        const added: string[] = [];
        orders.forEach(({ item, qty }) => {
          addItem(item, qty);
          added.push(`${qty}× ${item.name}`);
        });
        setLastOrders(added);
        toast.success(`Added: ${added.join(", ")}`);
      } else if (rejected.length === 0) {
        toast.info("Couldn't match any menu items. Try saying item names like 'two espresso and one latte'.");
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      setListening(false);
      if (event.error === "not-allowed") {
        toast.error("Microphone access denied. Please allow microphone permissions.");
      } else {
        toast.error(`Voice error: ${event.error}`);
      }
    };

    recognitionRef.current = recognition;
    lastTranscriptRef.current = "";
    setTranscript("");
    setLastOrders([]);
    setListening(true);
    recognition.start();
  }, [addItem, products]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  return (
    <div className="bg-card rounded-2xl p-6 shadow-lg gold-border text-center">
      <h3 className="font-serif text-xl text-gold mb-2 flex items-center justify-center gap-2">
        <Volume2 size={20} /> Voice Order
      </h3>
      <p className="text-muted-foreground text-sm mb-4">
        Say something like: <span className="text-cream italic">"Two espresso and one cold brew"</span>
      </p>

      <button
        onClick={listening ? stopListening : startListening}
        aria-label={listening ? "Stop voice ordering" : "Start voice ordering"}
        className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto transition-all duration-300 ${
          listening
            ? "bg-destructive text-destructive-foreground animate-pulse scale-110"
            : "bg-gradient-to-r from-gold to-gold-light text-primary-foreground hover:scale-105 gold-glow"
        }`}
      >
        {listening ? <MicOff size={28} /> : <Mic size={28} />}
      </button>

      <p className="text-xs text-muted-foreground mt-2">
        {listening ? "Listening... speak now" : "Tap to start"}
      </p>

      {transcript && (
        <div className="mt-4 bg-secondary rounded-xl p-3">
          <p className="text-sm text-cream">
            <span className="text-muted-foreground">Heard: </span>"{transcript}"
          </p>
        </div>
      )}

      {lastOrders.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 justify-center">
          {lastOrders.map((o, i) => (
            <span key={i} className="bg-gold/20 text-gold text-xs px-3 py-1 rounded-full border border-gold/30">
              ✓ {o}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export default VoiceOrder;
