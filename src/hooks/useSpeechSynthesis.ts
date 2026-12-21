import { useCallback, useEffect, useState } from "react";

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

/**
 * Strips markdown, raw JSON fragments, and internal-looking metadata so
 * speech synthesis only speaks safe, customer-friendly prose.
 */
export function sanitizeTextForSpeech(raw: string): string {
  return String(raw || "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\{[\s\S]*?\}/g, "")
    .replace(/[*_~`#>]/g, "")
    .replace(/₹\s*(\d+)/g, "$1 rupees")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
}

export interface UseSpeechSynthesisOptions {
  onStart?: () => void;
  onEnd?: () => void;
}

export function useSpeechSynthesis({ onStart, onEnd }: UseSpeechSynthesisOptions = {}) {
  const supported = isSpeechSynthesisSupported();
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  // Explicit opt-in required: automatic playback defaults to OFF
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [rate, setRate] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      try {
        const list = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
        setVoices(list.length > 0 ? list : synth.getVoices());
      } catch {
        setVoices([]);
      }
    };
    loadVoices();
    synth.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      synth.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, [supported]);

  const stop = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
    setIsSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (text: string) => {
      if (!supported || muted) return;
      const clean = sanitizeTextForSpeech(text);
      if (!clean) return;

      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        const utterance = new window.SpeechSynthesisUtterance(clean);
        utterance.rate = Math.min(1.4, Math.max(0.8, rate));
        if (selectedVoiceURI) {
          const match = voices.find((v) => v.voiceURI === selectedVoiceURI);
          if (match) utterance.voice = match;
        }
        utterance.onstart = () => {
          setError(null);
          setIsSpeaking(true);
          onStart?.();
        };
        utterance.onend = () => {
          setIsSpeaking(false);
          onEnd?.();
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          setError("Voice playback failed. Please read the response below.");
          onEnd?.();
        };
        synth.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setError("Speech playback is unavailable in this browser.");
      }
    },
    [muted, onEnd, onStart, rate, selectedVoiceURI, supported, voices]
  );

  useEffect(() => {
    return () => {
      if (supported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, [supported]);

  return {
    supported,
    isSpeaking,
    muted,
    setMuted,
    autoSpeak,
    setAutoSpeak,
    rate,
    setRate,
    voices,
    selectedVoiceURI,
    setSelectedVoiceURI,
    error,
    speak,
    stop,
  };
}
