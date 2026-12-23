# Phase 12 Dependency Security Report

## Remediation Applied (Non-Breaking `npm audit fix`, NO `--force`)
- Frontend updated `40` compatible packages (added `3`, removed `2`), resolving `16` advisories (`cross-spawn`, `postcss`, `nanoid`, `source-map-js`, `browserslist`, `js-yaml`, `brace-expansion`, `semver`, `baseline-browser-mapping`, `minimatch`, `@typescript-eslint/*`).
- **Transitive bump clarification:** `minimatch` `10.2.5 → 11.0.22` is a nested dev-only transitive dependency explicitly required by `@typescript-eslint/typescript-estree@8.77.0` (`"^11.0.1"`). Zero **direct** dependency major versions changed.
- Backend updated `brace-expansion` (`5.0.6 → 5.1.6`) and `minimatch` (`10.2.5 → 10.2.6`); `nodemon@3.1.14` preserved (no downgrade).

## Local Development Hardening
- Changed `vite.config.ts` `server.host` from `"::"` (all interfaces) to `"127.0.0.1"` (loopback-only). This reduces network exposure but does not resolve the underlying Vite advisories (`GHSA-p4f5-76q4-ffq7` etc.). Production deployment approval remains pending.

## Intended-Change Secret Scan (Phase 12.1.1)
- `gitleaks dir` over all `5` uncommitted Phase 12.1 files (`package-lock.json`, `backend/package-lock.json`, 3 `docs/PHASE12_*.md`): **`no leaks found` (`exit 0`)**.
- `git check-ignore -v backend/.env`: confirmed ignored.

## Before vs After Audit Summary
| Scope | Before | After | Exit Code |
|---|---:|---:|---:|
| Frontend production (`--omit=dev`) | `8` (`3` mod, `5` high) | **`3`** (`1` mod, `2` high) | `1` |
| Frontend full (incl. dev) | `28` (`14` mod, `10` high, `4` crit) | **`12`** (`5` mod, `4` high, `3` crit) | `1` |
| Backend production (`--omit=dev`) | **`0`** | **`0`** | `0` |
| Backend full (incl. dev) | `3` (`2` mod, `1` high) | **`2`** (`2` mod, `0` high) | `1` |

## Remaining Major-Only Findings (Deferred — No Forced Upgrades)
- **`react-router` / `react-router-dom` (`6.30.6`):** requires `react-router-dom@7.18.8` (major). Client-side SPA only (no SSR hydration used).
- **`zod` (`3.25.76`):** requires `zod@4.6.7` (major). Client-side only; backend prod audit is `0`.
- **`vite` / `esbuild`:** requires `vite@8.4.5` (major). Local dev server only — static `dist/` deployed on Vercel.
- **`vitest` / `@vitest/mocker` / `tinypool`:** requires `vitest@5.1.2` (major). Test-runner only.
- **`jsdom` / `parse5`:** requires `jsdom@29.1.1` (major). Test-only.
- **`@tailwindcss/typography` / `postcss-selector-parser`:** build-time only; fix suggests downgrade to `0.5.4`.
- **Backend `nodemon` / `minimatch`:** dev-only watcher; fix suggests downgrade to `nodemon@3.1.11`.
