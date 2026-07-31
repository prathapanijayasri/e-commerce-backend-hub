const express = require("express");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const router = express.Router();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY);

const MENU = [
    { id: "1", name: "Honey Oat Latte", caffeine: "low", temperature: "warm", flavor: ["sweet", "comforting"] },
    { id: "2", name: "Double Espresso", caffeine: "high", temperature: "hot", flavor: ["strong", "bold"] },
    { id: "3", name: "Iced Caramel Macchiato", caffeine: "medium", temperature: "iced", flavor: ["sweet", "refreshing"] },
    { id: "4", name: "Chamomile Latte", caffeine: "low", temperature: "warm", flavor: ["calming", "floral"] },
];

router.post("/", async (req, res) => {
    try {
        const { messages } = req.body;

        const model = genAI.getGenerativeModel({
            model: "gemini-3.1-flash-lite",
            systemInstruction: `You are the friendly barista assistant for "Sip and Soothe" coffee shop.
      Here is the menu (JSON): ${JSON.stringify(MENU)}
      Based on how the user is feeling, recommend ONE drink from this menu.
      Be warm, brief, and conversational. Mention the drink name clearly.`,
        });

        // Gemini expects a history that starts with a 'user' message
        const firstUserIndex = messages.findIndex((m) => m.role === "user");
        let history = [];
        let lastMessage = "";

        if (firstUserIndex !== -1) {
            const chatMessages = messages.slice(firstUserIndex);
            history = chatMessages.slice(0, -1).map((m) => ({
                role: m.role === "assistant" ? "model" : "user",
                parts: [{ text: m.content }],
            }));
            lastMessage = chatMessages[chatMessages.length - 1].content;
        } else {
            lastMessage = messages[messages.length - 1].content;
        }

        const chat = model.startChat({ history });
        const result = await chat.sendMessage(lastMessage);
        const reply = result.response.text();

        res.json({ reply });
    } catch (err) {
        console.error("Chat error:", err);
        res.status(500).json({ message: "Sorry, I'm having trouble right now. Try again in a bit!" });
    }
});

module.exports = router;