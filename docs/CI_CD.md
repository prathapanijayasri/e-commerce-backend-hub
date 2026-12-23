# CI/CD — Sip & Soothe 2.0

## Overview
GitHub Actions workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs continuous integration checks on pushes to `main`, pull requests targeting `main`, and manual `workflow_dispatch` triggers. It uses least-privilege permissions (`contents: read`) and requires **zero** production credentials or GitHub secrets.

## Jobs
1. **`quality` (Test, Lint, Typecheck & Build):**
   - `npm ci` & `npm --prefix backend ci` (Node.js 22, cached lockfiles)
   - `npm --prefix backend test` (isolated `MongoMemoryReplSet` — no Atlas/Gemini/Razorpay)
   - `npm test` (`vitest run` — runs once and exits)
   - `npm run lint`
   - `npx tsc -p tsconfig.app.json --noEmit`
   - `npm run build`
   - Production `dist/` dev-artifact exclusion check
2. **`secret-scan` (Gitleaks):**
   - Full Git history checkout (`fetch-depth: 0`)
   - `gitleaks git . --redact=100` (honors narrowly scoped `.gitleaksignore`)
3. **`dependency-audit` (npm audit):**
   - Runs backend prod, backend full, frontend prod, and frontend full audits preserving real exit codes (no `|| true`).
   - Kept as a separate job so passing functional tests/builds remain visible while unresolved major-only advisories (`react-router-dom`, `zod`, dev-only `vite`/`vitest`/`jsdom`/`nodemon`) remain surfaced for review.

## Deployment Restrictions
- This workflow performs **CI only** — no Vercel/Render deploy hooks or tokens are configured.
- Note: pushing to `main` may auto-trigger Vercel/Render if connected in their external dashboards.
- Production Razorpay remains disabled (`RAZORPAY_ENABLED=false`).

## Run Locally
```bash
npm --prefix backend test && npm test && npm run lint && npx tsc -p tsconfig.app.json --noEmit && npm run build
gitleaks git . --redact=100
```
