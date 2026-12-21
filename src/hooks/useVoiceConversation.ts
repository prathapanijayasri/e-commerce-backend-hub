import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { API_BASE_URL } from "@/config";
import { useCart } from "@/context/CartContext";
import { parseVoiceOrders } from "@/lib/voiceOrderParser";
import { Product } from "@/types/product";
import {
  VoiceAction,
  VoiceLocale,
  VoiceMessage,
  VoicePendingConfirmation,
  VoicePriceChange,
  VoiceStatus,
} from "@/types/voice";
import { useSpeechRecognition } from "./useSpeechRecognition";
import { useSpeechSynthesis } from "./useSpeechSynthesis";

const INITIAL_WELCOME: VoiceMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! Tap the mic or type below to search our menu, get personalized recommendations, or build a voice order. All voice cart changes require your confirmation.",
  timestamp: Date.now(),
};

const PRIVATE_ACTION_TYPES = new Set(["VIEW_ORDERS", "VIEW_CART", "REVIEW_CHECKOUT"]);

interface AgentVoiceResponse {
  success?: boolean;
  reply?: string;
  message?: string;
  products?: Product[];
  cartUpdated?: boolean;
  actions?: VoiceAction[];
  confirmation?: VoicePendingConfirmation | null;
  pendingConfirmations?: VoicePendingConfirmation[];
  code?: string;
  priceChanges?: VoicePriceChange[];
}

function makeMessageId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function useVoiceConversation(products: Product[] = []) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [locale, setLocale] = useState<VoiceLocale>("en-IN");
  const [messages, setMessages] = useState<VoiceMessage[]>([INITIAL_WELCOME]);
  const [draftText, setDraftText] = useState("");
  const [pendingConfirmations, setPendingConfirmations] = useState<VoicePendingConfirmation[]>([]);
  const [lastError, setLastError] = useState<string | null>(null);
  const [activeToken, setActiveToken] = useState<string | null>(() =>
    typeof window !== "undefined" ? localStorage.getItem("token") : null
  );

  const isSubmittingRef = useRef(false);
  const messagesRef = useRef<VoiceMessage[]>([INITIAL_WELCOME]);
  const queryClient = useQueryClient();
  const { addItem, refreshCart } = useCart();

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const synthesis = useSpeechSynthesis({
    onStart: () => setStatus("speaking"),
    onEnd: () => {
      setStatus((prev) =>
        prev === "speaking"
          ? pendingConfirmations.length > 0
            ? "awaiting_confirmation"
            : "idle"
          : prev
      );
    },
  });

  const appendMessage = useCallback((msg: VoiceMessage) => {
    setMessages((prev) => [...prev.slice(-11), msg]);
  }, []);

  const buildLocalFallbackProposal = useCallback(
    (text: string): { reply: string; proposals: VoicePendingConfirmation[]; isError: boolean } | null => {
      if (products.length === 0) return null;
      const { orders, rejected } = parseVoiceOrders(text, products);
      if (orders.length === 0 && rejected.length === 0) return null;

      const proposals: VoicePendingConfirmation[] = orders.map(({ item, qty }) => ({
        confirmationId: `local-${item.id}-${Date.now()}`,
        toolName: "addToCart",
        summary: `Add ${qty}× ${item.name} to your cart`,
        productName: item.name,
        quantity: qty,
        unitPrice: item.price,
        subtotal: item.price * qty,
        available: true,
        isLocalGuest: true,
        localProduct: item,
      }));

      const parts: string[] = [];
      if (proposals.length > 0) {
        parts.push(
          `I couldn't reach the AI Barista, so I matched these from the menu: ${proposals
            .map((p) => `${p.quantity}× ${p.productName} (₹${p.subtotal})`)
            .join(", ")}. Please review and confirm below.`
        );
      }
      if (rejected.length > 0) {
        parts.push(rejected.map((r) => r.reason).join(" "));
      }
      return { reply: parts.join(" "), proposals, isError: false };
    },
    [products]
  );

  const sendText = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isSubmittingRef.current) return;

      synthesis.stop();
      isSubmittingRef.current = true;
      setLastError(null);
      setStatus("processing");
      setDraftText("");

      const userMsg: VoiceMessage = {
        id: makeMessageId("usr"),
        role: "user",
        content: text,
        timestamp: Date.now(),
      };
      appendMessage(userMsg);

      const historyPayload = [...messagesRef.current.slice(-9), userMsg]
        .filter((m) => m.id !== "welcome")
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      const token = localStorage.getItem("token");
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      try {
        const res = await fetch(`${API_BASE_URL}/api/chat`, {
          method: "POST",
          headers,
          body: JSON.stringify({ messages: historyPayload, inputSource: "voice" }),
        });

        const data = (await res.json()) as AgentVoiceResponse;

        if (!res.ok) {
          // Safe fallback using deterministic parser for menu-item proposals ONLY (never bypasses confirmation)
          const fallback = buildLocalFallbackProposal(text);
          if (fallback) {
            appendMessage({
              id: makeMessageId("ast"),
              role: "assistant",
              content: fallback.reply,
              isFallback: true,
              timestamp: Date.now(),
            });
            if (fallback.proposals.length > 0) {
              setPendingConfirmations(fallback.proposals);
              setStatus("awaiting_confirmation");
            } else {
              setStatus("idle");
            }
            return;
          }

          const errMsg = data.message || data.reply || "Could not process your request right now.";
          setLastError(errMsg);
          setStatus("error");
          appendMessage({
            id: makeMessageId("err"),
            role: "assistant",
            content: errMsg,
            isError: true,
            retryText: text,
            timestamp: Date.now(),
          });
          return;
        }

        if (data.cartUpdated) {
          await refreshCart();
          void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
        }

        const nextPending =
          Array.isArray(data.pendingConfirmations) && data.pendingConfirmations.length > 0
            ? data.pendingConfirmations
            : data.confirmation
            ? [data.confirmation]
            : [];

        const replyText = data.message || data.reply || "How else can I help with your order?";
        const isPrivate = Boolean(
          data.actions?.some((a) => PRIVATE_ACTION_TYPES.has(a.type)) ||
            /\border\s*(#|number|history|status)\b/i.test(text)
        );

        appendMessage({
          id: makeMessageId("ast"),
          role: "assistant",
          content: replyText,
          products: data.products,
          actions: data.actions,
          isPrivate,
          timestamp: Date.now(),
        });

        if (nextPending.length > 0) {
          setPendingConfirmations(nextPending);
          setStatus("awaiting_confirmation");
        } else {
          setStatus("success");
        }

        // Only auto-speak if user explicitly opted in AND response is non-private
        if (synthesis.autoSpeak && !synthesis.muted && !isPrivate) {
          synthesis.speak(replyText);
        }
      } catch {
        const fallback = buildLocalFallbackProposal(text);
        if (fallback) {
          appendMessage({
            id: makeMessageId("ast"),
            role: "assistant",
            content: fallback.reply,
            isFallback: true,
            timestamp: Date.now(),
          });
          if (fallback.proposals.length > 0) {
            setPendingConfirmations(fallback.proposals);
            setStatus("awaiting_confirmation");
          } else {
            setStatus("idle");
          }
        } else {
          const errMsg = "Network error. Check your connection or try again.";
          setLastError(errMsg);
          setStatus("error");
          appendMessage({
            id: makeMessageId("err"),
            role: "assistant",
            content: errMsg,
            isError: true,
            retryText: text,
            timestamp: Date.now(),
          });
        }
      } finally {
        isSubmittingRef.current = false;
      }
    },
    [appendMessage, buildLocalFallbackProposal, queryClient, refreshCart, synthesis]
  );

  const recognition = useSpeechRecognition({
    locale,
    onBeforeStart: () => {
      // Prevent microphone/speaker feedback loop
      synthesis.stop();
      setLastError(null);
    },
    onFinalTranscript: (transcript) => {
      setDraftText(transcript);
      void sendText(transcript);
    },
    onError: (msg, code) => {
      setLastError(msg);
      setStatus(code === "unsupported" ? "unsupported" : "error");
    },
  });

  // Sync recognition status cleanly without contradictory states
  useEffect(() => {
    if (!recognition.supported && status === "idle") {
      setStatus("unsupported");
      return;
    }
    if (recognition.isRequestingPermission) {
      setStatus("requesting_permission");
    } else if (recognition.isListening) {
      setStatus("listening");
    } else if (status === "listening" || status === "requesting_permission") {
      setStatus(pendingConfirmations.length > 0 ? "awaiting_confirmation" : "idle");
    }
  }, [
    pendingConfirmations.length,
    recognition.isListening,
    recognition.isRequestingPermission,
    recognition.supported,
    status,
  ]);

  const confirmPending = useCallback(async () => {
    if (pendingConfirmations.length === 0 || isSubmittingRef.current) return;
    synthesis.stop();
    isSubmittingRef.current = true;
    setStatus("processing");

    const localItems = pendingConfirmations.filter((c) => c.isLocalGuest && c.localProduct);
    const serverIds = pendingConfirmations
      .filter((c) => !c.isLocalGuest)
      .map((c) => c.confirmationId);

    try {
      if (localItems.length > 0 && serverIds.length === 0) {
        const added: string[] = [];
        localItems.forEach((item) => {
          if (item.localProduct && item.quantity) {
            addItem(item.localProduct, item.quantity);
            added.push(`${item.quantity}× ${item.localProduct.name}`);
          }
        });
        setPendingConfirmations([]);
        setStatus("success");
        const msg = `Added to your cart: ${added.join(", ")}.`;
        appendMessage({ id: makeMessageId("ast"), role: "assistant", content: msg, timestamp: Date.now() });
        toast.success(msg);
        return;
      }

      const token = localStorage.getItem("token");
      if (!token) {
        setLastError("Please log in to confirm server cart actions.");
        setStatus("error");
        return;
      }

      const isBatch = serverIds.length > 1;
      const endpoint = isBatch
        ? `${API_BASE_URL}/api/chat/confirm-batch`
        : `${API_BASE_URL}/api/chat/confirm`;
      const body = isBatch
        ? { confirmationIds: serverIds }
        : { confirmationId: serverIds[0] };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const data = (await res.json()) as AgentVoiceResponse;
      setPendingConfirmations([]);

      if (res.ok && data.success) {
        await refreshCart();
        void queryClient.invalidateQueries({ queryKey: ["recommendations"] });
        const reply = data.message || data.reply || "Cart updated!";
        setStatus("success");
        appendMessage({ id: makeMessageId("ast"), role: "assistant", content: reply, timestamp: Date.now() });
        toast.success(reply);
      } else {
        let errMsg = data.message || data.reply || "Could not confirm that action.";
        if (data.code === "PRICE_CHANGED" && Array.isArray(data.priceChanges) && data.priceChanges.length > 0) {
          const detail = data.priceChanges
            .map((p) => `${p.productName}: ₹${p.previousPrice} → ₹${p.currentPrice}`)
            .join(", ");
          errMsg = `Price updated (${detail}). Your previous proposal was cancelled — please submit your order again to confirm the new price.`;
        }
        setLastError(errMsg);
        setStatus("error");
        appendMessage({ id: makeMessageId("err"), role: "assistant", content: errMsg, isError: true, timestamp: Date.now() });
        toast.error(errMsg);
      }
    } catch {
      const errMsg = "Network error while confirming. Please check your cart before retrying.";
      setLastError(errMsg);
      setStatus("error");
      appendMessage({ id: makeMessageId("err"), role: "assistant", content: errMsg, isError: true, timestamp: Date.now() });
    } finally {
      isSubmittingRef.current = false;
    }
  }, [addItem, appendMessage, pendingConfirmations, queryClient, refreshCart, synthesis]);

  const cancelPending = useCallback(async () => {
    const serverIds = pendingConfirmations
      .filter((c) => !c.isLocalGuest)
      .map((c) => c.confirmationId);
    setPendingConfirmations([]);
    setStatus("idle");

    if (serverIds.length > 0) {
      const token = localStorage.getItem("token");
      if (token) {
        try {
          await fetch(`${API_BASE_URL}/api/chat/confirm/cancel`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ confirmationIds: serverIds }),
          });
        } catch {
          // Safe to ignore cancel network failures; confirmations expire server-side
        }
      }
    }
  }, [pendingConfirmations]);

  const editPending = useCallback(() => {
    const summaryText = pendingConfirmations
      .map((c) => (c.quantity && c.productName ? `${c.quantity} ${c.productName}` : c.summary))
      .join(" and ");
    void cancelPending();
    setDraftText(summaryText ? `Add ${summaryText}` : "");
  }, [cancelPending, pendingConfirmations]);

  const resetConversation = useCallback(() => {
    recognition.cancel();
    synthesis.stop();
    setPendingConfirmations([]);
    setMessages([INITIAL_WELCOME]);
    setDraftText("");
    setLastError(null);
    setStatus(recognition.supported ? "idle" : "unsupported");
  }, [recognition, synthesis]);

  // Clear private voice state immediately on logout or account switch
  useEffect(() => {
    const interval = setInterval(() => {
      const current = localStorage.getItem("token");
      if (current !== activeToken) {
        setActiveToken(current);
        resetConversation();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [activeToken, resetConversation]);

  return {
    status,
    locale,
    setLocale,
    messages,
    draftText,
    setDraftText,
    pendingConfirmations,
    lastError,
    recognition,
    synthesis,
    sendText,
    confirmPending,
    cancelPending,
    editPending,
    resetConversation,
  };
}
