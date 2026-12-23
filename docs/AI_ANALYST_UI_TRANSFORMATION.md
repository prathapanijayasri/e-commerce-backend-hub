# AI Business Analyst UI Transformation (Phase 10.5)

## Key Updates
- **No auto-invocation:** Suggested questions in `src/pages/admin/AiAnalyst.tsx` now populate the input composer and focus it instead of immediately invoking `/api/admin/analyst/chat`. Users must explicitly press **Ask**.
- **Design System Alignment:** Semantic `surface-card`, `numeric-tabular`, `text-primary`, `bg-warning/15`, and accessible `focus-visible` states.
- **Honest Unavailable Display:** Null/suppressed metric values render as `"Unavailable"` (never `0`).
- **Preserved Read-Only Architecture:** All 12 read-only admin analyst tools remain separate from the 11 customer AI Barista tools (23 total). Zero mutation tools were added.
- **Isolated Mock Support:** `backend/scripts/startIsolatedBrowserTest.js --mock-ai` now injects `analystAiClient` using a deterministic mock provider (refuses `NODE_ENV=production`, zero live Gemini calls) exercising the real Express route, RBAC, tool registry, Zod schemas, analytics services, and privacy suppression.
