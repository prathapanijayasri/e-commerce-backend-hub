# Gemini SDK Migration Guide (`docs/GEMINI_SDK_MIGRATION.md`)

## Summary

Phase 3.2 migrated Sip & Soothe from the deprecated **`@google/generative-ai` (`0.24.1`)** SDK to the official **`@google/genai`** SDK (`^3.12.0`).

---

## Key Code Changes

| Area | Legacy (`@google/generative-ai`) | Official (`@google/genai`) |
| :--- | :--- | :--- |
| Import | `const { GoogleGenerativeAI } = require("@google/generative-ai")` | `const { GoogleGenAI } = require("@google/genai")` |
| Client | `new GoogleGenerativeAI(apiKey)` | `new GoogleGenAI({ apiKey })` |
| Generation | `model.startChat({ history }).sendMessage(parts)` | `ai.models.generateContent({ model, contents, config })` |
| System prompt | `getGenerativeModel({ systemInstruction })` | `config: { systemInstruction }` |
| Tools | `getGenerativeModel({ tools })` | `config: { tools: [{ functionDeclarations }] }` |
| Response content | `response.candidates[0].content.parts` | Full `response.candidates[0].content` preserved verbatim (including `thoughtSignature` and `functionCall.id`) |

---

## Reliability & Security Fixes Included

1. **Function-call round-trip fidelity:** Preserves original `rawModelContent` and echoes `functionCall.id` inside `functionResponse` parts in strict `user → model → user` order.
2. **Model stickiness:** Reuses `state.selectedModel` for subsequent turns in the same conversation so `thoughtSignature` matches its issuing model.
3. **Sanitized HTTP `400` diagnostics:** Logs scrubbed error messages in development mode only (`sanitizeErrorDetail` redacts `AIza...`, `key=...`, and `Bearer ...`).
4. **HTTP `429` quota protection:** Stops fallback storms after 2 rate-limited models (`429 RATE_LIMIT`).
5. **Strict exclusive budget filtering:** Phrases like `"under ₹300"` enforce `$lt` so ₹300 items are excluded.
6. **Allergen-aware recovery:** Deterministic fallback responses explicitly report `allergens: unknown — please ask café staff` when allergen/ingredient questions fail on Turn 2.

---

## Verification

- **Automated tests:** `npm --prefix backend test` and `npm test` (mocked `@google/genai` client + `MongoMemoryReplSet`).
- **Opt-in live check (hard max 6 calls):**
  ```bash
  cd backend && node scripts/evalAgent.js --confirm-live
  ```
