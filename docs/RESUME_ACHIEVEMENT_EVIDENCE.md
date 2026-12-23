# Sip & Soothe 2.0 — Resume Achievement Evidence Matrix

| Resume Achievement | Verified Implementation & Source | Metric | Limitation / Interview Note |
|---|---|---|---|
| **Full-stack coffee commerce platform** | React 18, TypeScript, Express 5 (`backend/app.js`), MongoDB Atlas (`backend/models/*.js`) | `12` Mongoose models, `10` admin pages, `12` canonical products | Single monolithic SPA + Express API (not microservices) |
| **Dual Agentic AI systems (23 tools)** | `backend/ai/toolRegistry.js` (`11` Barista) & `backend/ai/businessAnalyst/analystToolRegistry.js` (`12` Analyst) | `23` registered tools, 3-model Gemini fallback | Tool-enabled function calling — no RAG, fine-tuning, or LangChain |
| **Confirmation-first AI & voice ordering** | `AgentConfirmation`, `AgentMutationReceipt`, `useSpeechRecognition.ts`, `useSpeechSynthesis.ts` | Single-use tokens, 20s timeout, `en-IN`/`en-US`/`en-GB` | AI cannot place orders, charge cards, or issue refunds |
| **Transactional backend & RBAC** | `backend/config/env.js`, `orderManagementService.js`, `inventoryReservationService.js` | `JWT_SECRET >= 32` chars, `expectedStatusVersion`, `restockedAt` | Demo and merchant stock strictly isolated |
| **Razorpay-ready payment architecture** | `backend/services/payments/`, `src/pages/PaymentStatus.tsx` | Verified via isolated mocks (`P1–P6`) | **Disabled in production** — no real money processed |
| **Order tracking architecture** | `backend/realtime/`, `src/pages/OrderTracking.tsx` | Lifecycle + honest missing-timestamp fallback | Production Vercel uses **REST polling**, not persistent WebSockets |
| **Automated testing & production smoke** | `backend/tests/*.test.js`, `src/test/*.test.tsx` | **`204/204`** automated (`117` BE + `87` FE), **`23/23`** smoke | Previously verified baseline (not re-run for docs) |
| **CI/CD & secret scanning** | `.github/workflows/ci.yml`, `.gitleaksignore` | `quality` + `secret-scan` passing; `0` leaks | `dependency-audit` fails on residual major-only advisories |
| **Performance & accessibility** | `HeroSection.tsx` (WebP), `index.html`, `src/index.css`, `CustomerChatBotGate.tsx` | Mobile Lighthouse **`89 → 96`**, LCP **`3.7s → 2.7s`**, Accessibility **`100`**, main JS `417.57 kB` raw / `128.93 kB` gzip | Local lab Lighthouse measurements (not field CWV or formal WCAG certification) |

## Claims to Avoid in Resumes & Interviews
- Do **not** claim real-money Razorpay payments or live Test Mode webhook verification.
- Do **not** claim persistent production WebSockets on Vercel.
- Do **not** claim zero total npm vulnerabilities (`3` frontend prod / `12` full / `2` backend dev remain).
- Do **not** claim formal WCAG 2.2 AA certification, PCI compliance, or formal differential privacy.
- Do **not** claim RAG, vector DBs, LangChain/LangGraph, fine-tuned LLMs, Java/Python in this repo, or invented user/revenue growth metrics.
