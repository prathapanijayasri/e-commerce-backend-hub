# Analyst Architecture

```mermaid
flowchart LR
  AdminUI["/admin/ai-analyst (lazy)"] -->|POST /api/admin/analyst/chat| Route["adminAnalystRoutes.js"]
  Route -->|DB-backed verifyToken + requireAdmin| Agent["analystAgent.js"]
  Agent -->|Pre-check PII / mutations / injection| Safety["analystSafety.js"]
  Agent -->|Bounded loop: max 4 rounds, 6 calls| Gemini["geminiClient.js (@google/genai)"]
  Gemini -->|Structured functionCall| Exec["analystToolExecutor.js"]
  Exec -->|Strict Zod + allowlist + timeout| Svc["businessAnalyticsService.js"]
  Svc -->|maxTimeMS 10s read-only| DB[(MongoDB Atlas)]
  Exec --> Val["analystResponseValidator.js"]
  Val -->|Evidence + Metrics + Charts + Recommendations| AdminUI
```

## Separation from Customer AI Barista
- Separate system prompts (`analystPrompt.js` vs `systemPrompt.js`)
- Separate tool registries (12 read-only admin tools vs 11 customer tools — zero overlap)
- Separate API endpoints (`/api/admin/analyst/*` vs `/api/chat`)
- Separate rate limits and React Query scopes (`["admin", "analyst", accountKey, ...]`)
