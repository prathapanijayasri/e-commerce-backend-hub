# AI Barista Testing & Evaluation Guide (`docs/AGENT_TESTING.md`)

## Automated Deterministic Tests (Mocked Gemini + `MongoMemoryReplSet`)

Run with:
```bash
npm --prefix backend test
npm test
```

- **Backend Agent Tests (`backend/tests/agent.test.js`):**
  - Budget search excluding legacy `iPhone 15`
  - Multi-step `checkStock` → `addToCart` → `getCart`
  - Unknown tool rejection & `MAX_ITERATIONS` bound
  - Recovery after model failure following `addToCart` (no double mutation)
  - Guest blocked from private tools (`LOGIN_REQUIRED`)
  - Invalid JWT returns `401` (never downgraded to guest)
  - Model-supplied `userId` stripped (cross-user isolation)
  - Advisory question triggers single-use `AgentConfirmation` (replay returns `409`)
  - Duplicate mutation receipt idempotency
  - Excessive quantity (`100`) rejected without silent clamping
  - `prepareCheckout` never creates orders or deducts inventory
  - `updateCart` & `removeFromCart` scoped strictly to authenticated user
- **Frontend Agent Tests (`src/test/agentChatBot.test.tsx`):**
  - Structured product cards, tool execution badges, action buttons
  - Safe plain-text rendering of XSS payloads

## Opt-In Live Gemini Evaluation

Never runs automatically during `npm test`. To test real Gemini function calling against non-destructive guest scenarios:
```bash
cd backend
node scripts/evalAgent.js --confirm-live
```
Requires `GEMINI_API_KEY` and `MONGO_URI` in `backend/.env`. Runs only 3 safe read-only prompts (no cart mutations, no orders).
