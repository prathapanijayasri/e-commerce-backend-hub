import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { API_BASE_URL } from "@/config";
import { X, Send, Coffee } from "lucide-react";

interface Message {
    role: "user" | "assistant";
    content: string;
}

const ChatBot = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([
        { role: "assistant", content: "Hey! ☕ How are you feeling today? Tell me your mood and I'll suggest the perfect drink!" },
    ]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    const sendMessage = async () => {
        if (!input.trim() || loading) return;

        const userMessage: Message = { role: "user", content: input };
        setMessages((prev) => [...prev, userMessage]);
        setInput("");
        setLoading(true);

        try {
            const token = localStorage.getItem("token");

            const res = await fetch(`${API_BASE_URL}/api/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token && { Authorization: `Bearer ${token}` }),
                },
                body: JSON.stringify({ messages: [...messages, userMessage] }),
            });

            const text = await res.text();
            let data: any = {};
            try {
                data = JSON.parse(text);
            } catch {
                throw new Error(res.ok ? "Invalid response from server" : `Server Error (${res.status}): Please check backend configuration/logs`);
            }

            if (!res.ok) {
                throw new Error(data.message || "Something went wrong");
            }

            setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
        } catch (err: any) {
            toast.error(err.message || "Chat failed, try again!");
            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: "Sorry, I'm having a little trouble. Please try again in a moment! ☕" },
            ]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
            {/* Chat Window */}
            {isOpen && (
                <div
                    className="w-80 sm:w-96 rounded-2xl overflow-hidden shadow-2xl gold-border flex flex-col"
                    style={{ height: 460, background: "var(--card, #1a1208)" }}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-4 py-3 border-b border-gold/30"
                        style={{ background: "linear-gradient(135deg, #6f4e37, #3d1f0a)" }}>
                        <div className="flex items-center gap-2">
                            <span className="text-2xl">☕</span>
                            <div>
                                <p className="text-cream font-serif font-semibold text-sm leading-none">Sip & Soothe</p>
                                <p className="text-gold text-xs mt-0.5">Barista Assistant</p>
                            </div>
                        </div>
                        <button
                            onClick={() => setIsOpen(false)}
                            className="w-7 h-7 rounded-full bg-gold/20 flex items-center justify-center text-cream hover:bg-gold/40 transition-colors"
                        >
                            <X size={14} />
                        </button>
                    </div>

                    {/* Messages */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {messages.map((m, i) => (
                            <div
                                key={i}
                                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                            >
                                {m.role === "assistant" && (
                                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-gold to-gold/60 flex items-center justify-center text-sm mr-2 flex-shrink-0 mt-1">
                                        ☕
                                    </div>
                                )}
                                <span
                                    className={`px-3 py-2 rounded-2xl text-sm max-w-[75%] leading-relaxed ${
                                        m.role === "user"
                                            ? "bg-gradient-to-r from-gold to-gold/80 text-primary-foreground rounded-br-sm"
                                            : "bg-secondary text-cream rounded-bl-sm"
                                    }`}
                                >
                                    {m.content}
                                </span>
                            </div>
                        ))}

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
                    <div className="flex items-center gap-2 px-3 py-3 border-t border-gold/20">
                        <input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                            placeholder="How are you feeling today?"
                            disabled={loading}
                            className="flex-1 bg-secondary text-cream placeholder:text-muted-foreground text-sm px-3 py-2 rounded-full border border-gold/20 outline-none focus:border-gold/50 transition-colors disabled:opacity-50"
                        />
                        <button
                            onClick={sendMessage}
                            disabled={loading || !input.trim()}
                            className="w-9 h-9 rounded-full bg-gradient-to-r from-gold to-gold/80 flex items-center justify-center text-primary-foreground hover:scale-105 transition-transform disabled:opacity-40 disabled:scale-100 flex-shrink-0"
                        >
                            <Send size={15} />
                        </button>
                    </div>
                </div>
            )}

            {/* Toggle Button */}
            <button
                onClick={() => setIsOpen((o) => !o)}
                className="w-14 h-14 rounded-full bg-gradient-to-br from-gold to-gold/70 flex items-center justify-center text-primary-foreground shadow-lg hover:scale-110 transition-all duration-300 gold-glow relative"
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