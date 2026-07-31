import { useState } from "react";
import { toast } from "sonner";
import { API_BASE_URL } from "@/config";

interface Message {
    role: "user" | "assistant";
    content: string;
}

const ChatBot = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([
        { role: "assistant", content: "Hey! How are you feeling today? I can suggest a coffee for your mood ☕" },
    ]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);

    const sendMessage = async () => {
        if (!input.trim()) return;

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

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.message || "Something went wrong");
            }

            setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
        } catch (err: any) {
            toast.error(err.message || "Chat failed, try again!");
            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: "Sorry, something went wrong. Try again!" },
            ]);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ position: "fixed", bottom: 20, right: 20, zIndex: 1000 }}>
            {isOpen ? (
                <div
                    style={{
                        width: 320,
                        height: 420,
                        background: "#fff",
                        borderRadius: 12,
                        boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
                        display: "flex",
                        flexDirection: "column",
                    }}
                >
                    <div style={{ padding: 12, borderBottom: "1px solid #eee", fontWeight: 600 }}>
                        Sip & Soothe Assistant
                        <button
                            onClick={() => setIsOpen(false)}
                            style={{ float: "right", background: "none", border: "none", cursor: "pointer" }}
                        >
                            ✕
                        </button>
                    </div>

                    <div style={{ flex: 1, overflowY: "auto", padding: 12 }}>
                        {messages.map((m, i) => (
                            <div
                                key={i}
                                style={{
                                    textAlign: m.role === "user" ? "right" : "left",
                                    margin: "6px 0",
                                }}
                            >
                                <span
                                    style={{
                                        display: "inline-block",
                                        padding: "8px 12px",
                                        borderRadius: 12,
                                        background: m.role === "user" ? "#6f4e37" : "#f1f1f1",
                                        color: m.role === "user" ? "#fff" : "#000",
                                        maxWidth: "80%",
                                    }}
                                >
                                    {m.content}
                                </span>
                            </div>
                        ))}
                        {loading && <div style={{ fontSize: 12, color: "#999" }}>typing...</div>}
                    </div>

                    <div style={{ display: "flex", borderTop: "1px solid #eee" }}>
                        <input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
                            placeholder="Type how you're feeling..."
                            style={{ flex: 1, border: "none", padding: 10, outline: "none" }}
                        />
                        <button onClick={sendMessage} style={{ padding: "0 16px", border: "none", background: "#6f4e37", color: "#fff" }}>
                            Send
                        </button>
                    </div>
                </div>
            ) : (
                <button
                    onClick={() => setIsOpen(true)}
                    style={{
                        width: 56,
                        height: 56,
                        borderRadius: "50%",
                        background: "#6f4e37",
                        color: "#fff",
                        border: "none",
                        fontSize: 24,
                        cursor: "pointer",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
                    }}
                >
                    ☕
                </button>
            )}
        </div>
    );
};

export default ChatBot;