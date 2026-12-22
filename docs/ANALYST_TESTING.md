# Analyst Testing Strategy & Phase 9.1 Results

## Automated Suites (Isolated `MongoMemoryReplSet`, Mocked Gemini)
- Backend (`npm --prefix backend test`): includes `backend/tests/phase9_analyst.test.js` and `backend/tests/phase9_1_security_accuracy.test.js` (mid-request demotion/deletion DB check, empty-DB NaN/Infinity safety across all 12 tools, DST/invalid timezone & date range validation, all 8 CSV report types with leading whitespace/control-char formula injection neutralization, `maxToolCalls` cap, and business collection immutability).
- Frontend (`npm test`): includes `src/test/phase9AiAnalyst.test.tsx` (evidence chips, fallback badge, NaN chart rejection, and conversation clearing on admin account switch).

## Controlled Live Gemini Evaluation (Phase 9.1 — 9/12 Budget Used)
Executed against isolated `MongoMemoryReplSet` with synthetic fixtures using `gemini-3.5-flash-lite` (no production Atlas data):
- Scenario A (Business overview): **FALLBACK** (`AI_TIMEOUT`, 1 call, 12,065ms)
- Scenario B (Top 3 products): **FALLBACK** (HTTP `503` on round 2, 2 calls, 8,325ms)
- Scenario C (Low demo stock): **LIVE PASS** (`getInventoryInsights`, 2 calls, 7,194ms)
- Scenario D (This week vs last week): **LIVE PASS** (`compareBusinessPeriods`, 2 calls, 7,551ms)
- Scenario E (Follow-up "last month"): **LIVE PASS** (`getTopProducts`, 2 calls, 13,188ms)

## Local Startup Ports
- Backend: `npm --prefix backend run dev` (port `5001`)
- Frontend: `npm run dev` (port `8080`, configured in `vite.config.ts`)
- Admin Analyst URL: `http://localhost:8080/admin/ai-analyst`
