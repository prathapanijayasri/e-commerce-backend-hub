const express = require("express");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const router = express.Router();

const MENU = [
    { id: "espresso",    name: "Espresso",         price: 250, caffeine: "high",   temperature: "hot",  flavor: ["strong", "bold", "concentrated"] },
    { id: "cappuccino", name: "Cappuccino",        price: 350, caffeine: "medium", temperature: "hot",  flavor: ["creamy", "frothy", "balanced"] },
    { id: "latte",      name: "Latte",             price: 350, caffeine: "medium", temperature: "hot",  flavor: ["smooth", "milky", "mild"] },
    { id: "mocha",      name: "Mocha",             price: 400, caffeine: "medium", temperature: "hot",  flavor: ["chocolatey", "sweet", "indulgent"] },
    { id: "americano",  name: "Americano",         price: 300, caffeine: "high",   temperature: "hot",  flavor: ["bold", "smooth", "strong"] },
    { id: "macchiato",  name: "Macchiato",         price: 325, caffeine: "high",   temperature: "hot",  flavor: ["intense", "bold", "strong"] },
    { id: "cortado",    name: "Cortado",           price: 325, caffeine: "medium", temperature: "hot",  flavor: ["balanced", "smooth", "mild"] },
    { id: "flat-white", name: "Flat White",        price: 375, caffeine: "high",   temperature: "hot",  flavor: ["strong", "velvety", "smooth"] },
    { id: "drip",       name: "Drip Coffee",       price: 200, caffeine: "medium", temperature: "hot",  flavor: ["classic", "simple", "light"] },
    { id: "cold-brew",  name: "Cold Brew",         price: 425, caffeine: "high",   temperature: "iced", flavor: ["smooth", "refreshing", "strong"] },
    { id: "matcha",     name: "Iced Matcha Latte", price: 450, caffeine: "low",    temperature: "iced", flavor: ["earthy", "refreshing", "calming"] },
    { id: "chai",       name: "Chai Latte",        price: 350, caffeine: "low",    temperature: "hot",  flavor: ["spiced", "comforting", "warm"] },
];

router.post("/", async (req, res) => {
    try {
        const apiKey = process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
            return res.status(500).json({ message: "GEMINI_API_KEY is missing in Vercel environment variables." });
        }

        const genAI = new GoogleGenerativeAI(apiKey);
        const { messages } = req.body;

        const model = genAI.getGenerativeModel({
            model: "gemini-3.5-flash",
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