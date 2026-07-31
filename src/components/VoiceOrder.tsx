import { useState, useRef, useCallback } from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { menuItems } from "@/data/menuItems";
import { toast } from "sonner";

const numberWords: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

function parseOrders(transcript: string) {
  const text = transcript.toLowerCase();
  const results: { item: typeof menuItems[0]; qty: number }[] = [];

  // Try to match patterns like "2 espresso", "three latte", "one cold brew and 2 mocha"
  for (const item of menuItems) {
    const nameVariants = [item.name.toLowerCase()];
    // Also match without spaces for compound names
    if (item.name.includes(" ")) {
      nameVariants.push(item.name.toLowerCase().replace(/\s+/g, ""));
    }

    for (const variant of nameVariants) {
      // Pattern: number + item name
      const patterns = [
        new RegExp(`(\\d+)\\s+${variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "i"),
        ...Object.keys(numberWords).map(
          (w) => new RegExp(`${w}\\s+${variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "i")
        ),
        new RegExp(`${variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "i"), // just the name = 1
      ];

      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          let qty = 1;
          if (match[1] && /^\d+$/.test(match[1])) {
            qty = parseInt(match[1]);
          } else {
            const firstWord = match[0].split(/\s+/)[0];
            if (numberWords[firstWord]) qty = numberWords[firstWord];
          }
          // Avoid duplicates
          if (!results.find((r) => r.item.id === item.id)) {
            results.push({ item, qty });
          }
          break;
        }
      }
    }
  }

  return results;
}

const VoiceOrder = () => {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [lastOrders, setLastOrders] = useState<string[]>([]);
  const recognitionRef = useRef<any>(null);
  const { addItem } = useCart();

  const startListening = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error("Voice ordering is not supported in this browser. Try Chrome.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-IN";

    recognition.onresult = (event: any) => {
      let result = "";
      for (let i = 0; i < event.results.length; i++) {
        result += event.results[i][0].transcript;
      }
      setTranscript(result);
    };

    recognition.onend = () => {
      setListening(false);
      // Process final transcript
      if (recognitionRef.current?._lastTranscript) {
        const orders = parseOrders(recognitionRef.current._lastTranscript);
        if (orders.length > 0) {
          const added: string[] = [];
          orders.forEach(({ item, qty }) => {
            for (let i = 0; i < qty; i++) addItem(item);
            added.push(`${qty}× ${item.name}`);
          });
          setLastOrders(added);
          toast.success(`Added: ${added.join(", ")}`);
        } else {
          toast.info("Couldn't match any menu items. Try saying item names like 'two espresso and one latte'.");
        }
      }
    };

    recognition.onerror = (event: any) => {
      setListening(false);
      if (event.error === "not-allowed") {
        toast.error("Microphone access denied. Please allow microphone permissions.");
      } else {
        toast.error(`Voice error: ${event.error}`);
      }
    };

    recognitionRef.current = recognition;
    recognitionRef.current._lastTranscript = "";
    setTranscript("");
    setLastOrders([]);
    setListening(true);
    recognition.start();

    // Track final transcript
    const origOnResult = recognition.onresult;
    recognition.onresult = (event: any) => {
      let result = "";
      for (let i = 0; i < event.results.length; i++) {
        result += event.results[i][0].transcript;
      }
      setTranscript(result);
      recognitionRef.current._lastTranscript = result;
    };
  }, [addItem]);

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
