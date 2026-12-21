# Sip & Soothe — Agentic AI Barista (`docs/AI_AGENT.md`)

## Traditional Chatbot vs. Agentic AI Barista

| Aspect | Phase 1–2 Chatbot | Phase 3 Agentic AI Barista |
| :--- | :--- | :--- |
| **Data Access** | Static menu prompt stuffed into `systemInstruction` | Live, bounded **Gemini Function Calling** tools |
| **Actions** | Text recommendations only | Searches menu, checks stock, recommends, manages cart, inspects orders, prepares checkout |
| **Safety** | Prompt-only instructions | Server-side allowlist, Zod validation, JWT auth, explicit intent gate, single-use confirmations, durable idempotency |
| **UI Output** | Plain text bubble | Structured response: product cards, tool badges, action buttons, confirmation buttons, real-time cart sync |

---

## SDK Choice (Phase 3.2 Migration)

Sip & Soothe uses the official **`@google/genai`** SDK (`GoogleGenAI`, `ai.models.generateContent`). The legacy `@google/generative-ai` (`0.24.1`) package has been uninstalled from both `backend/package.json` and root `package.json`.

### Key Migration Improvements
- Preserves the exact `response.candidates[0].content` object (`role`, `parts`, `thoughtSignature`, and `functionCall.id`) across multi-step tool round trips.
- Echoes `functionCall.id` inside `functionResponse` parts.
- Prioritizes the model already selected in the conversation so `thoughtSignature` stays consistent with its issuing model.
- Stops fallback retry storms after 2 HTTP `429` quota/rate-limit errors (`429 RATE_LIMIT`).
- Logs sanitized HTTP `400` error details in development mode only (scrubbing `AIza...`, `key=...`, and `Bearer ...`).
- Enforces strict exclusive budget filtering (`"under ₹300"` → `< 300`, excluding ₹300 items).
- Includes unknown allergen guidance inside deterministic recovery responses.

---

## Architecture Diagram

```mermaid
flowchart TD
    UI["ChatBot.tsx\n(Product Cards, Actions, CartContext Sync)"] -->|"POST /api/chat\nPOST /api/chat/confirm"| Route["backend/routes/chat.js\n(optionalAuth / verifyToken + Zod + RateLimit)"]
    Route --> Agent["baristaAgent.js\n(Bounded Loop: max 6 iters, 10 tools)"]
    Agent --> Gemini["geminiClient.js\n(5-model fallback + timeout)"]
    Agent --> Exec["toolExecutor.js\n(Allowlist, Auth, Intent, Idempotency)"]
    Exec --> Tools["11 Controlled Tools\n(backend/ai/tools/*)"]
    Tools --> Services["productService / cartService / Order Model"]
    Services --> DB["MongoDB Atlas\n(products, carts, orders, receipts, confirmations)"]
```

---

## Execution Flow

1. Request validated by Zod + rate limiter + `optionalAuth` (invalid JWT → `401`, no token → guest).
2. `baristaAgent.js` acquires a per-user concurrency slot (max `2`), builds the system prompt, and fetches only permitted `functionDeclarations` (4 public tools for guests; 11 tools for authenticated users).
3. Gemini responds with either final text or structured `functionCalls`.
4. `toolExecutor.js` validates each tool against the allowlist, strips untrusted `userId`/`role`/`email`, checks permissions, validates arguments with Zod, enforces explicit mutation intent (creating a single-use `AgentConfirmation` if ambiguous), checks `AgentMutationReceipt` idempotency, and calls the backend service.
5. Tool results are fed back to Gemini until a final text response is generated or a safety bound (`maxIterations`, `maxToolCalls`, `totalTimeoutMs`) is reached.
6. If a mutation succeeded and Gemini fails to produce the final text, the agent recovers cleanly with the real cart result without re-running the mutation.
7. `responseFormatter.js` returns a validated structured JSON response (`reply`, `message`, `products`, `cartUpdated`, `cart`, `actions`, `toolExecutions`, `requiresConfirmation`, `confirmation`).
