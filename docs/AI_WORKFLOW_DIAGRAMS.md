# Sip & Soothe 2.0 — AI & Voice Workflow Diagrams

All workflows below reflect the actual server-enforced orchestration code (`main` @ `fed1405`). Both AI systems are strictly separated: **11 customer tools** vs **12 read-only admin tools** (`23` total).

---

## 1. Customer Agentic AI Barista Workflow (`11` Tools)

```mermaid
sequenceDiagram
  actor C as Customer
  participant UI as ChatBot.tsx
  participant API as /api/chat
  participant A as baristaAgent.js
  participant G as Google Gemini (@google/genai)
  participant DB as MongoDB Atlas / Services

  C->>UI: Submit natural-language request
  UI->>API: POST /api/chat (optional JWT)
  API->>A: Validate body & build auth-scoped context
  A->>G: Send prompt + 11 tool declarations
  G-->>A: Tool call (e.g., searchMenu or addToCart)
  A->>A: Zod validate args + auth + policy checks

  alt Unauthorized / Invalid Args
    A-->>UI: Sanitized LOGIN_REQUIRED / error
  else Read-only tool (searchMenu, getProductDetails, checkStock, recommendDrink, getCart, getOrderHistory, getOrderStatus, prepareCheckout)
    A->>DB: Execute authorized service
    DB-->>A: Structured result
    A->>G: Function response (fallback chain on 503/timeout)
    G-->>A: Grounded answer
    A-->>UI: Response + structured cards
  else State-mutating tool (addToCart, updateCart, removeFromCart)
    A->>A: 3-state intent gate (denied / confirm / authorized)
    alt Voice-origin or ambiguous/mismatched text
      A->>DB: Store single-use AgentConfirmation (owner, expiry, cartVersion, price)
      A-->>UI: Confirmation card (review item, qty, price)
      C->>UI: Approve or Cancel
      UI->>API: POST /api/chat/confirm (or /cancel)
      API->>DB: Verify owner, expiry, price/stock & atomic receipt
      DB-->>API: Execute cart mutation once (or reject replay)
      API-->>UI: Authoritative cart result
    else Direct unambiguous imperative text matching args
      A->>DB: Execute mutation transactionally + AgentMutationReceipt
      DB-->>A: Authoritative cart result
      A-->>UI: Grounded confirmation + updated cart
    end
  end
```

- **Explicit boundary:** AI Barista **cannot** place orders, process payments, or issue refunds.
- **Availability:** Customer widget is excluded from all `/admin/*` routes via `CustomerChatBotGate.tsx`.
- **Sources:** `backend/ai/baristaAgent.js`, `backend/ai/toolRegistry.js`, `backend/routes/chat.js`, `src/components/ChatBot.tsx`.

---

## 2. Admin AI Business Analyst Workflow (`12` Read-Only Tools)

```mermaid
sequenceDiagram
  actor A as Administrator
  participant UI as AiAnalyst.tsx
  participant API as /api/admin/analyst/chat
  participant RBAC as verifyToken + requireAdmin
  participant AG as analystAgent.js
  participant G as Google Gemini
  participant S as businessAnalyticsService.js

  A->>UI: Fill prompt (suggestions do NOT auto-submit) & click Ask
  UI->>API: POST /api/admin/analyst/chat (JWT)
  API->>RBAC: Verify JWT + live DB role === "admin"
  alt Not authenticated / Not admin
    RBAC-->>UI: 401 / 403
  else Authorized admin
    RBAC->>AG: Run bounded loop (max 4 iterations / 6 tools / 25s)
    AG->>G: Send prompt + 12 read-only tool declarations
    G-->>AG: Tool call + date preset
    AG->>S: Validate Zod schema & execute bounded MongoDB aggregation
    S-->>AG: Metrics + privacy suppression (small cohort < 3 → null)
    alt Gemini available
      AG->>G: Return structured evidence
      G-->>AG: Grounded explanation
    else Gemini unavailable / timeout / 429
      AG-->>AG: Deterministic fallback summary
    end
    AG-->>UI: Answer + evidence chips + Recharts specs (null → "Unavailable")
  end
```

- **All 12 read-only tools:** `getBusinessOverview`, `getOrderTrends`, `getTopProducts`, `getCategoryPerformance`, `getInventoryInsights`, `getPeakOrderingHours`, `getCustomerInsights`, `getCustomerRetention`, `getProductCombinations`, `compareBusinessPeriods`, `getFulfillmentInsights`, `getCancellationInsights`.
- **Privacy note:** Small-cohort (`< 3`) and complementary suppression protect customer aggregates (this is **not** formal differential privacy).
- **Sources:** `backend/ai/businessAnalyst/analystAgent.js`, `analystToolRegistry.js`, `backend/routes/adminAnalystRoutes.js`, `src/pages/admin/AiAnalyst.tsx`.

---

## 3. Voice Ordering Workflow (Web Speech API)

```mermaid
flowchart TB
  START["Customer taps Push-to-Talk"] --> SUP{"SpeechRecognition supported?"}
  SUP -- No --> UNSUP["Show graceful unsupported notice"]
  SUP -- Yes --> PERM{"Microphone permission granted?"}
  PERM -- Denied --> DENIED["Show permission feedback"]
  PERM -- Granted --> LISTEN["Listening (20s timeout · en-IN / en-US / en-GB)"]
  LISTEN --> TRANS["Editable transcript (interim + final)"]
  TRANS --> EMPTY{"Valid non-empty text?"}
  EMPTY -- No --> ERR["Prompt user to retry / type"]
  EMPTY -- Yes --> SEND["Submit voice-origin request to /api/chat"]
  SEND --> CONF{"Cart mutation proposed?"}
  CONF -- No --> RESP["Display AI response (+ optional opt-in TTS)"]
  CONF -- Yes --> CARD["Single-use Confirmation Card"]
  CARD -- Cancel --> CANCEL["Cancel proposal (no cart change)"]
  CARD -- Confirm --> EXEC["Server revalidates price/stock & mutates cart once"]
  EXEC --> RESP
```

- **Safety:** Voice input **never** bypasses single-use confirmation tokens and **cannot** place orders or trigger payments. Speech recognition aborts and speech synthesis cancels automatically on unmount.
- **Sources:** `src/components/voice/VoiceAssistant.tsx`, `src/hooks/useSpeechRecognition.ts`, `src/hooks/useSpeechSynthesis.ts`.
