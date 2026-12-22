# Analyst Deployment Notes & Local Startup

- Fully compatible with local Express, Vercel serverless (`api/index.js`), and Render blueprint.
- Bounded timeouts: `ANALYST_TOTAL_TIMEOUT_MS = 25000`, `ANALYST_MODEL_TIMEOUT_MS = 12000`, MongoDB `maxTimeMS = 10000`.
- Missing `GEMINI_API_KEY` gracefully triggers deterministic analytics summaries instead of breaking the admin dashboard or CSV exports.
- No production Atlas indexes were created during Phase 9 / 9.2.

## Local Startup Commands
```bash
# Backend (port 5001)
npm --prefix backend run dev

# Frontend default (port 8080 from vite.config.ts)
npm run dev

# Frontend alternative when port 8080 is occupied (e.g., local Jenkins)
npm run dev -- --port 8081
```
- Backend health check: `http://localhost:5001/api/health`
- Admin Analyst URL (port 8081): `http://localhost:8081/admin/ai-analyst`

## Live Evaluation Safety Gate
`backend/scripts/evalAnalystLive.js` requires explicit `--confirm-live` opt-in, runs against isolated `MongoMemoryReplSet` with synthetic data only, and enforces a hard `MAX_PROVIDER_CALLS = 12` cap.
