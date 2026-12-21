import { useCallback, useEffect, useRef, useState } from "react";
import { VoiceLocale } from "@/types/voice";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal?: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives?: number;
  onstart: (() => void) | null;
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

const DEFAULT_RECORDING_TIMEOUT_MS = 20_000;

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as WindowWithSpeechRecognition;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

function mapRecognitionError(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied. Allow microphone access or type your order below.";
    case "no-speech":
      return "No speech detected. Tap the mic and try speaking clearly.";
    case "audio-capture":
      return "No microphone was found. Connect a mic or use the text input below.";
    case "network":
      return "Speech recognition network error. Check your connection or type your order below.";
    case "aborted":
      return "";
    default:
      return `Voice recognition error (${code}). You can retry or type your order below.`;
  }
}

export interface UseSpeechRecognitionOptions {
  locale?: VoiceLocale;
  timeoutMs?: number;
  onFinalTranscript?: (transcript: string) => void;
  onError?: (message: string, code: string) => void;
  onBeforeStart?: () => void;
}

export function useSpeechRecognition({
  locale = "en-IN",
  timeoutMs = DEFAULT_RECORDING_TIMEOUT_MS,
  onFinalTranscript,
  onError,
  onBeforeStart,
}: UseSpeechRecognitionOptions = {}) {
  const supported = isSpeechRecognitionSupported();
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submittedRef = useRef(false);
  const cancelledRef = useRef(false);
  const finalBufferRef = useRef("");
  const interimBufferRef = useRef("");

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearTimer();
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already-stopped recognition instances
    }
    setIsRequestingPermission(false);
    setIsListening(false);
  }, [clearTimer]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    clearTimer();
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort errors
    }
    recognitionRef.current = null;
    setIsRequestingPermission(false);
    setIsListening(false);
    setInterimTranscript("");
    setError(null);
  }, [clearTimer]);

  const clearTranscript = useCallback(() => {
    finalBufferRef.current = "";
    interimBufferRef.current = "";
    setInterimTranscript("");
    setFinalTranscript("");
    setError(null);
  }, []);

  const start = useCallback(() => {
    if (!supported) {
      const msg = "Speech recognition is not supported in this browser. Use Chrome/Edge or type below.";
      setError(msg);
      onError?.(msg, "unsupported");
      return;
    }

    // Cancel any existing session first to prevent duplicate listeners
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    onBeforeStart?.();

    const speechWindow = window as WindowWithSpeechRecognition;
    const Ctor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = locale;
    recognition.maxAlternatives = 1;

    submittedRef.current = false;
    cancelledRef.current = false;
    finalBufferRef.current = "";
    interimBufferRef.current = "";
    setInterimTranscript("");
    setFinalTranscript("");
    setError(null);
    setIsRequestingPermission(true);

    recognition.onstart = () => {
      setIsRequestingPermission(false);
      setIsListening(true);
      clearTimer();
      timeoutRef.current = setTimeout(() => {
        try {
          recognition.stop();
        } catch {
          // Ignore
        }
      }, timeoutMs);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let nextFinal = "";
      let nextInterim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result?.[0]?.transcript ?? "";
        if (result?.isFinal) {
          nextFinal += text;
        } else {
          nextInterim += text;
        }
      }
      const trimmedFinal = nextFinal.trim();
      const trimmedInterim = nextInterim.trim();

      if (trimmedFinal) {
        finalBufferRef.current = trimmedFinal;
        setFinalTranscript(trimmedFinal);
      }
      interimBufferRef.current = trimmedInterim;
      setInterimTranscript(trimmedInterim);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      clearTimer();
      setIsRequestingPermission(false);
      setIsListening(false);
      recognitionRef.current = null;
      const mapped = mapRecognitionError(event.error);
      if (mapped) {
        setError(mapped);
        onError?.(mapped, event.error);
      }
    };

    recognition.onend = () => {
      clearTimer();
      setIsRequestingPermission(false);
      setIsListening(false);
      recognitionRef.current = null;

      if (cancelledRef.current || submittedRef.current) return;

      const resolved = (finalBufferRef.current || interimBufferRef.current).trim();
      setInterimTranscript("");
      if (!resolved) return;

      submittedRef.current = true;
      setFinalTranscript(resolved);
      onFinalTranscript?.(resolved);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      clearTimer();
      setIsRequestingPermission(false);
      setIsListening(false);
      recognitionRef.current = null;
      const msg = "Could not start microphone. Please try again or type your order below.";
      setError(msg);
      onError?.(msg, "start-failed");
    }
  }, [clearTimer, locale, onBeforeStart, onError, onFinalTranscript, supported, timeoutMs]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      clearTimer();
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null;
    };
  }, [clearTimer]);

  return {
    supported,
    isRequestingPermission,
    isListening,
    interimTranscript,
    finalTranscript,
    setFinalTranscript,
    error,
    start,
    stop,
    cancel,
    clearTranscript,
  };
}
