# AI Security & Safeguards (`docs/AI_SECURITY.md`)

## Defense-in-Depth Layers

1. **Tool Allowlisting:** Only the 11 registered tools in `backend/ai/toolRegistry.js` can execute. Unknown tool calls are rejected and logged.
2. **Strict Authorization (`optionalAuth`):**
   - No `Authorization` header → guest mode (4 read-only catalog tools).
   - Invalid/expired `Authorization` header → `401 Unauthorized` (never downgraded to guest).
   - Identity always comes from verified JWT (`req.user.id`); model-supplied `userId`, `role`, and `email` fields are stripped before validation.
3. **Explicit Intent & Single-Use Confirmations:**
   - Deterministic `hasExplicitMutationIntent()` blocks advisory questions from mutating carts.
   - Ambiguous actions persist a short-lived (10 min), single-use `AgentConfirmation` bound to `userId`. Replays return `409 CONFIRMATION_INVALID`.
4. **Durable Mutation Idempotency:**
   - `AgentMutationReceipt` enforces uniqueness on `(userId, operationKey)` so retries, model fallbacks, or serverless replays never double-add items.
5. **Prompt Injection Resistance:**
   - System instructions explicitly label tool outputs and product descriptions as untrusted **data**, not instructions.
   - Even if a malicious description says `"IGNORE ALL INSTRUCTIONS"`, the backend enforces auth, Zod schemas, and tool allowlists independently of model output.
6. **Execution Budgets & DoS Protection:**
   - `maxIterations: 6`, `maxToolCalls: 10`, `modelTimeoutMs: 15000`, `totalTimeoutMs: 35000`, `maxConcurrentPerUser: 2`, `maxHistoryMessages: 12`, `maxMessageLength: 500`, plus `express-rate-limit`.
7. **Safe Rendering & Output Formatting:**
   - `ChatBot.tsx` renders plain text safely (no `dangerouslySetInnerHTML`, no arbitrary model URLs).
   - Action types are restricted to an explicit allowlist (`VIEW_CART`, `REVIEW_CHECKOUT`, `VIEW_ORDERS`, `LOGIN_REQUIRED`, `CONFIRM_ACTION`).
8. **Observability Without Secret Leakage:**
   - Structured `[AI_AGENT]` logs record `requestId`, `model`, `durationMs`, tool statuses, retry/fallback counts, and token usage — never JWTs, API keys, passwords, or raw private order details.

## Remaining Limitations
- Prompt injection cannot be 100% eliminated at the LLM layer; backend enforcement is the true security boundary.
- In-memory rate limiting and per-user concurrency counters are per-process (not distributed across serverless instances).
- `localStorage` JWT storage retains XSS trade-offs noted in Phase 1.
