import { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { API_BASE_URL } from "@/config";
import { useCart } from "@/context/CartContext";
import { Product } from "@/types/product";
import { X, Send, Coffee, ShoppingCart, RotateCcw, Check } from "lucide-react";

interface AgentAction {
    type: "VIEW_CART" | "REVIEW_CHECKOUT" | "VIEW_ORDERS" | "LOGIN_REQUIRED" | "ADD_TO_CART" | "CONFIRM_ACTION";
    productCode?: string;
    confirmationId?: string;
    label?: string;
}

interface ToolExecutionBadge {
    tool: string;
    status: string;
    label?: string;
}

interface PendingConfirmation {
    confirmationId: string;
    toolName: string;
    summary: string;
}

interface AgentApiResponse {
    success?: boolean;
    reply?: string;
    message?: string;
    products?: Product[];
    cartUpdated?: boolean;
    actions?: AgentAction[];
    toolExecutions?: ToolExecutionBadge[];
    requiresConfirmation?: boolean;
    confirmation?: PendingConfirmation | null;
    code?: string;
}

interface Message {
    role: "user" | "assistant";
    content: string;
    products?: Product[];
    actions?: AgentAction[];
    toolExecutions?: ToolExecutionBadge[];
    confirmation?: PendingConfirmation | null;
    isError?: boolean;
    retryPrompt?: string;
}

const INITIAL_MESSAGE: Message = {
    role: "assistant",
    content: "Hey! ☕ I'm Sip & Soothe's AI Barista. Ask for a recommendation, check our menu, manage your cart, or prepare demo checkout!",
};

const SUGGESTED_PROMPTS = [
    "Recommend something under 300 rupees.",
    "I want a hot coffee.",
    "Add two espressos to my cart.",
    "Show my cart.",
    "Prepare my checkout.",
];

const ChatBot = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [activeToken, setActiveToken] = useState<string | null>(() =>
        typeof window !== "undefined" ? localStorage.getItem("token") : null
    );
    const [consumedConfirmations, setConsumedConfirmations] = useState<Record<string, boolean>>({});
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const openerRef = useRef<HTMLButtonElement>(null);
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { addItem, refreshCart } = useCart();

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setIsOpen(false);
                window.setTimeout(() => openerRef.current?.focus(), 0);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isOpen]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    // Clear private conversation context if auth token changes (logout / account switch)
    useEffect(() => {
        const interval = setInterval(() => {
            const current = localStorage.getItem("token");
            if (current !== activeToken) {
                setActiveToken(current);
                setMessages([INITIAL_MESSAGE]);
                setConsumedConfirmations({});
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [activeToken]);

    const handleAgentResponse = useCallback(
        async (data: AgentApiResponse, fallbackRetry?: string) => {
            if (data.cartUpdated) {
                await refreshCart();
                void queryClient.invalidateQueries({ queryKey: ["products"] });
            }

            const replyText = data.message || data.reply || "How can I help you today?";
            setMessages((prev) => [
                ...prev,
                {
                    role: "assistant",
                    content: replyText,
                    products: Array.isArray(data.products) ? data.products : undefined,
                    actions: Array.isArray(data.actions) ? data.actions : undefined,
                    toolExecutions: Array.isArray(data.toolExecutions) ? data.toolExecutions : undefined,
                    confirmation: data.requiresConfirmation ? data.confirmation : null,
                    isError: data.success === false,
                    retryPrompt: data.success === false ? fallbackRetry : undefined,
                },
            ]);
        },
        [queryClient, refreshCart]
    );

    const sendMessage = async (overrideText?: string) => {
        const textToSend = (overrideText ?? input).trim();
        if (!textToSend || loading) return;

        const userMessage: Message = { role: "user", content: textToSend };
        const outgoingHistory = [...messages, userMessage]
            .slice(-12)
            .map(({ role, content }) => ({ role, content }));

        if (!overrideText) {
            setMessages((prev) => [...prev, userMessage]);
            setInput("");
        }
        setLoading(true);

        try {
            const token = localStorage.getItem("token");
            const res = await fetch(`${API_BASE_URL}/api/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token && { Authorization: `Bearer ${token}` }),
                },
                body: JSON.stringify({ messages: outgoingHistory }),
            });

            const text = await res.text();
            let data: AgentApiResponse = {};
            try {
                data = JSON.parse(text) as AgentApiResponse;
            } catch {
                throw new Error(res.ok ? "Invalid response from server" : `Server Error (${res.status})`);
            }

            if (res.status === 401) {
                localStorage.removeItem("token");
                toast.error("Session expired. Please log in again.");
                setMessages((prev) => [
                    ...prev,
                    {
                        role: "assistant",
                        content: "Your session expired. Please log in again to access your cart or orders.",
                        actions: [{ type: "LOGIN_REQUIRED" }],
                        isError: true,
                    },
                ]);
                return;
            }

            if (!res.ok) {
                throw new Error(
                    data.message ||
                        data.reply ||
                        (res.status === 503
                            ? "The AI Barista is temporarily unavailable in this environment."
                            : `Unable to reach AI Barista (HTTP ${res.status}).`)
                );
            }

            await handleAgentResponse(data, textToSend);
        } catch (err: unknown) {
            const errorMessage = err instanceof Error ? err.message : "Chat failed, try again!";
            toast.error(errorMessage);
            setMessages((prev) => [
                ...prev,
                {
                    role: "assistant",
                    content:
                        errorMessage && errorMessage !== "Failed to fetch"
                            ? `${errorMessage} ☕`
                            : "Sorry, I'm having a little trouble connecting. Please try again in a moment! ☕",
                    isError: true,
                    retryPrompt: textToSend,
                },
            ]);
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmAction = async (confirmationId: string) => {
        if (consumedConfirmations[confirmationId]) return;
        const token = localStorage.getItem("token");
        if (!token) {
            navigate("/auth");
            return;
        }
        setConsumedConfirmations((prev) => ({ ...prev, [confirmationId]: true }));
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/chat/confirm`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ confirmationId }),
            });
            const data = (await res.json()) as AgentApiResponse;
            if (!res.ok) {
                throw new Error(data.message || "Confirmation failed");
            }
            await handleAgentResponse(data);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "Unable to confirm action");
        } finally {
            setLoading(false);
        }
    };

    const handleActionClick = (action: AgentAction) => {
        if (action.type === "VIEW_CART") {
            setIsOpen(false);
            navigate("/");
            setTimeout(() => {
                document.querySelector("#cart")?.scrollIntoView({ behavior: "smooth" });
            }, 100);
        } else if (action.type === "REVIEW_CHECKOUT") {
            setIsOpen(false);
            navigate("/checkout");
        } else if (action.type === "VIEW_ORDERS") {
            setIsOpen(false);
            navigate("/my-orders");
        } else if (action.type === "LOGIN_REQUIRED") {
            setIsOpen(false);
            navigate("/auth");
        } else if (action.type === "CONFIRM_ACTION" && action.confirmationId) {
            void handleConfirmAction(action.confirmationId);
        }
    };

    const getActionLabel = (action: AgentAction) => {
        switch (action.type) {
            case "VIEW_CART":
                return "View Cart";
            case "REVIEW_CHECKOUT":
                return "Review Checkout";
            case "VIEW_ORDERS":
                return "My Orders";
            case "LOGIN_REQUIRED":
                return "Log In";
            case "CONFIRM_ACTION":
                return action.label ? `Confirm: ${action.label}` : "Confirm";
            default:
                return "Continue";
        }
    };

    return (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
            {/* Chat Window */}
            {isOpen && (
                <div
                    className="w-[calc(100vw-2rem)] sm:w-96 h-[520px] max-h-[calc(100vh-7rem)] bg-card rounded-2xl overflow-hidden shadow-2xl border border-border flex flex-col"
                    role="dialog"
                    aria-label="Sip & Soothe AI Barista"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 bg-espresso border-b border-border">
                        <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                                <Coffee size={16} aria-hidden="true" />
                            </span>
                            <div>
                                <p className="text-warm-cream font-serif font-semibold text-sm leading-none">Sip &amp; Soothe</p>
                                <p className="text-primary text-xs mt-0.5">AI Barista · Menu &amp; Cart Guide</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setIsOpen(false);
                                window.setTimeout(() => openerRef.current?.focus(), 0);
                            }}
                            aria-label="Close coffee assistant"
                            className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-warm-cream hover:bg-primary hover:text-primary-foreground transition-colors"
                        >
                            <X size={15} aria-hidden="true" />
                        </button>
                    </div>

                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {messages.map((m, i) => (
                            <div key={i} className="space-y-2">
                                <div className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                                    {m.role === "assistant" && (
                                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-gold to-gold/60 flex items-center justify-center text-sm mr-2 flex-shrink-0 mt-1">
                                            ☕
                                        </div>
                                    )}
                                    <div
                                        className={`px-3 py-2 rounded-2xl text-sm max-w-[82%] leading-relaxed whitespace-pre-wrap ${
                                            m.role === "user"
                                                ? "bg-gradient-to-r from-gold to-gold/80 text-primary-foreground rounded-br-sm"
                                                : "bg-secondary text-cream rounded-bl-sm"
                                        }`}
                                    >
                                        {m.content}
                                    </div>
                                </div>

                                {/* Concise execution badges */}
                                {m.toolExecutions && m.toolExecutions.length > 0 && (
                                    <div className="flex flex-wrap gap-1 ml-9">
                                        {m.toolExecutions.map((te, idx) => (
                                            <span
                                                key={idx}
                                                className="text-[10px] px-2 py-0.5 rounded-full bg-gold/10 text-gold border border-gold/20"
                                            >
                                                {te.label || te.tool}: {te.status}
                                            </span>
                                        ))}
                                    </div>
                                )}

                                {/* Structured product recommendation cards */}
                                {m.products && m.products.length > 0 && (
                                    <div className="ml-9 space-y-2">
                                        {m.products.slice(0, 4).map((p) => (
                                            <div
                                                key={p.id}
                                                className="flex items-center gap-2.5 p-2 rounded-xl bg-secondary/80 border border-gold/20"
                                            >
                                                <img
                                                    src={p.image}
                                                    alt={p.name}
                                                    className="w-11 h-11 rounded-lg object-cover flex-shrink-0"
                                                />
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-cream text-xs font-semibold truncate">{p.name}</p>
                                                    <p className="text-gold text-xs font-medium">₹{p.price}</p>
                                                </div>
                                                <button
                                                    onClick={() => {
                                                        addItem(p, 1);
                                                        toast.success(`${p.name} added to cart`);
                                                    }}
                                                    disabled={p.demoStock === 0 || p.isAvailable === false}
                                                    aria-label={`Add ${p.name} to cart`}
                                                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-gold text-primary-foreground hover:opacity-90 disabled:opacity-40 flex items-center gap-1"
                                                >
                                                    <ShoppingCart size={11} /> Add
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Action / Confirmation buttons */}
                                {((m.actions && m.actions.length > 0) || m.retryPrompt) && (
                                    <div className="flex flex-wrap gap-1.5 ml-9">
                                        {m.actions?.map((action, idx) => {
                                            const isConsumedConfirm =
                                                action.type === "CONFIRM_ACTION" &&
                                                Boolean(action.confirmationId && consumedConfirmations[action.confirmationId]);
                                            return (
                                                <button
                                                    key={idx}
                                                    disabled={isConsumedConfirm || loading}
                                                    onClick={() => handleActionClick(action)}
                                                    className="px-2.5 py-1 rounded-full text-xs font-medium border border-gold/40 text-gold hover:bg-gold hover:text-primary-foreground transition-colors flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                                                >
                                                    {action.type === "CONFIRM_ACTION" && <Check size={12} />}
                                                    {isConsumedConfirm ? "Confirmed" : getActionLabel(action)}
                                                </button>
                                            );
                                        })}
                                        {m.retryPrompt && (
                                            <button
                                                onClick={() => void sendMessage(m.retryPrompt)}
                                                disabled={loading}
                                                className="px-2.5 py-1 rounded-full text-xs font-medium border border-destructive/50 text-destructive hover:bg-destructive/10 transition-colors flex items-center gap-1"
                                            >
                                                <RotateCcw size={12} /> Retry
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}

                        {/* Suggested prompts on fresh conversation */}
                        {messages.length === 1 && !loading && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {SUGGESTED_PROMPTS.map((prompt) => (
                                    <button
                                        key={prompt}
                                        onClick={() => void sendMessage(prompt)}
                                        className="text-[11px] px-2.5 py-1 rounded-full bg-gold/10 text-gold border border-gold/25 hover:bg-gold/20 transition-colors text-left"
                                    >
                                        {prompt}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Typing indicator */}
                        {loading && (
                            <div className="flex justify-start items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-gold to-gold/60 flex items-center justify-center text-sm flex-shrink-0">
                                    ☕
                                </div>
                                <div className="bg-secondary px-4 py-3 rounded-2xl rounded-bl-sm flex gap-1 items-center">
                                    <span className="w-1.5 h-1.5 bg-gold rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                                    <span className="w-1.5 h-1.5 bg-gold rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                                    <span className="w-1.5 h-1.5 bg-gold rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input */}
                    <div className="flex items-center gap-2 px-3 py-3 border-t border-border bg-card">
                        <input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                                    void sendMessage();
                                }
                            }}
                            placeholder="Ask for a drink or manage your cart..."
                            disabled={loading}
                            aria-label="Message AI Barista"
                            className="flex-1 bg-secondary text-foreground placeholder:text-muted-foreground text-sm px-3.5 py-2 rounded-full border border-border outline-none focus:border-primary/60 transition-colors disabled:opacity-50"
                        />
                        <button
                            type="button"
                            onClick={() => void sendMessage()}
                            disabled={loading || !input.trim()}
                            aria-label="Send message"
                            className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-40 flex-shrink-0"
                        >
                            <Send size={15} aria-hidden="true" />
                        </button>
                    </div>
                </div>
            )}

            {/* Toggle Button */}
            <button
                ref={openerRef}
                type="button"
                onClick={() => setIsOpen((o) => !o)}
                aria-expanded={isOpen}
                className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-primary-foreground shadow-lg hover:opacity-95 transition-opacity gold-glow relative"
                aria-label="Open coffee assistant"
            >
                {isOpen ? <X size={22} /> : <Coffee size={22} />}
                {!isOpen && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-card" />
                )}
            </button>
        </div>
    );
};

export default ChatBot;
