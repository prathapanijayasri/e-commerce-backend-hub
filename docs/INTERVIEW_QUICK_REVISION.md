# Sip & Soothe 2.0 — Interview Quick Revision & Cheat Sheet

> **Candidate:** Jayasri Prathapani — 4th Year Integrated M.Tech, VIT-AP
> **Live Demo:** https://e-commerce-backend-hub.vercel.app
> **GitHub:** https://github.com/prathapanijayasri/e-commerce-backend-hub
> **Companion Guide:** [TECHNICAL_INTERVIEW_GUIDE.md](./TECHNICAL_INTERVIEW_GUIDE.md)

---

## 1. Practical 7-Day Preparation Plan (60–90 min/day)

| Day | Focus Area | Time | What to Practice |
|---|---|---|---|
| **Day 1** | Pitch & Architecture | 60 min | Memorize 30s & 60s pitches aloud. Sketch the React → Express 5 → MongoDB Atlas + Dual AI flow on paper without looking. Review Category A (Q1–Q8). |
| **Day 2** | Agentic AI & Voice | 90 min | Master the 11 customer tools vs. 12 admin tools, fallback chain, `AgentConfirmation`, `AgentMutationReceipt`, `PRICE_CHANGED`, history opt-out gate, and voice ordering. Review Category B (Q9–Q23). |
| **Day 3** | Backend & Database | 75 min | Draw the 12 Mongoose models grouped by domain. Trace `InventoryReservation` vs. `InventoryMovement`, ACID checkout transaction, `statusVersion`, and Express 5 middleware. Review Categories D & E (Q34–Q53). |
| **Day 4** | Frontend, UX & Performance | 60 min | Practice explaining React Query caching, `React.lazy`, WebP hero (Lighthouse 89 → 96), contrast fixes, `CustomerChatBotGate`, and `useSpeech*` cleanup. Review Category C (Q24–Q33). |
| **Day 5** | Security, Payments & Tracking | 75 min | Drill JWT/DB-backed RBAC, IDOR prevention, differencing suppression, Gitleaks, residual audit triage, disabled Razorpay mock flow, and Socket.IO vs. polling fallback. Review Categories F & G (Q54–Q70). |
| **Day 6** | CI/CD, Testing & System Design | 75 min | Practice explaining 204 tests (`MongoMemoryReplSet` + Vitest), Phase 13.2 `NODE_ENV` fix, 23/23 smoke tests, and 3–4 future system-design questions (clearly labeled *not implemented*). Review Category H (Q71–Q80) + Section 4. |
| **Day 7** | Mock Interview & Final Polish | 60–90 min | Do one timed mock: 60s intro → 1 deep walkthrough (AI Barista or Demo Checkout) → 5 random Q&As → 2 HR questions → honest limitations summary. Review Section 2 Cheat Sheet. |

---

## 2. Last-Minute Interview Cheat Sheet

### 30-Second Pitch
> "I built **Sip & Soothe 2.0**, a full-stack specialty coffee platform with dual Agentic AI assistants on Google Gemini (`@google/genai`). Customers get an AI Barista with 11 validated tools, confirmation-first voice ordering, and duplicate-request protection. Admins get a separate RBAC-protected AI Business Analyst with 12 read-only analytics tools. It runs on React 18, TypeScript, Express 5, and MongoDB Atlas, backed by 204 previously verified automated tests, GitHub Actions CI, and Vercel deployment — with real Razorpay disabled and production tracking using REST polling fallback."

### Stack Snapshot
- **Frontend:** React `18.3`, TypeScript `5.8`, Vite `5.4`, Tailwind CSS `3.4`, shadcn/ui, Radix UI, React Router `6.30`, TanStack Query `5.83`, Recharts `2.15`, Web Speech API
- **Backend:** Node.js `22`, Express `5.2`, MongoDB Atlas, Mongoose `9.x`, `@google/genai`, JWT, `bcryptjs`, Zod, Helmet, CORS, `express-rate-limit`, Socket.IO
- **CI/CD & Deploy:** Vercel (`vercel.json` + `api/index.js`), GitHub Actions (`.github/workflows/ci.yml`), Gitleaks `v8.24.2`

### Request & AI Flow
```text
Browser (React SPA)
  ├─ /api/* (HTTPS) ──► Express 5 (Helmet → CORS → Rate Limit → Auth → Zod)
  │                         ├─ Services ──► MongoDB Atlas (12 Mongoose Models)
  │                         ├─ Customer AI Barista (11 tools + confirmations)
  │                         └─ Admin AI Analyst (12 read-only tools + DB RBAC)
  └─ Order Tracking ──► Socket.IO (stateful servers) / REST Polling (Vercel)
```

### Dual AI Tool Counts
- **Gemini Fallback Chain:** `gemini-3.5-flash-lite` → `gemini-3.5-flash` → `gemini-flash-latest`
- **11 Customer AI Barista Tools (`backend/ai/toolRegistry.js`):**
  - *8 Read-only:* `searchMenu`, `getProductDetails`, `checkStock`, `recommendDrink`, `getCart`, `getOrderHistory`, `getOrderStatus`, `prepareCheckout`
  - *3 Mutation (confirmation required):* `addToCart`, `updateCart`, `removeFromCart`
- **12 Read-Only Admin AI Business Analyst Tools (`backend/ai/businessAnalyst/analystToolRegistry.js`):**
  `getBusinessOverview`, `getOrderTrends`, `getTopProducts`, `getCategoryPerformance`, `getInventoryInsights`, `getPeakOrderingHours`, `getCustomerInsights`, `getCustomerRetention`, `getProductCombinations`, `compareBusinessPeriods`, `getFulfillmentInsights`, `getCancellationInsights`

### 12 MongoDB Models (`backend/models/`)
- **Identity & Privacy:** `User`, `CustomerPreference`
- **Commerce:** `Product`, `Cart`, `Order`
- **Inventory:** `InventoryReservation`, `InventoryMovement`
- **Payments:** `Payment`, `PaymentEvent`
- **AI Safety:** `AgentConfirmation`, `AgentMutationReceipt`
- **Governance:** `AdminAuditLog` (`entityType`: `product`, `inventory`, `order`, `security`)

### 5 Core Security Mechanisms
1. **3-state AI confirmation policy + price revalidation:** Voice-origin mutations always require `AgentConfirmation` (ownership, TTL expiry, replay protection, `cartSnapshotVersion`, `reviewedUnitPriceMinor` → `PRICE_CHANGED`); text-origin confirms on ambiguous/mismatched input and denies advisory/injection; direct imperative text executes transactionally with `AgentMutationReceipt`.
2. **Request-wide history privacy gate:** Opting out physically blocks `getOrderHistory` & `getOrderStatus` and forces `recommendDrink.useHistory = false`.
3. **Database-backed RBAC & IDOR protection:** Admin routes re-check `admin` role in MongoDB; customer routes scope queries to verified JWT owner (`JWT_SECRET >= 32` chars in prod).
4. **Customer-analytics differencing mitigation:** Sensitive customer aggregate metrics restricted to fixed non-overlapping calendar periods and suppressed on overlapping custom ranges.
5. **Production boundary enforcement:** CI scopes `NODE_ENV=production` to build (stripping mock payment/design routes); Gitleaks scans commits; `vite.config.ts` binds `host: "127.0.0.1"`.

### 5 Major Engineering Achievements
1. Built dual isolated Gemini tool-calling agents (23 total tools) with zero unconfirmed cart mutations.
2. Implemented ACID checkout transactions + `statusVersion` optimistic concurrency + `InventoryMovement` ledger.
3. Improved local mobile Lighthouse Performance **89 → 96** (FCP `1.5s → 0.9s`, LCP `3.7s → 2.7s`, WebP hero `-82.6%`).
4. Resolved real-world production bugs: `NODE_ENV=test` CI leak (`fed1405`), `CustomerChatBotGate` overlap, AA contrast fixes, and `OrderTrackingTimeline` fallback label.
5. Maintained strict test & security discipline: `204/204` automated tests, `23/23` live prod smoke tests, and `0` Gitleaks leaks across committed history.

### Key Verified Metrics
| Metric | Value |
|---|---|
| Automated tests (previously verified) | **204 / 204** (`117/117` backend / 29 suites + `87/87` frontend / 21 files) |
| Live production smoke tests (developer-confirmed) | **23 / 23** (on Vercel) |
| ESLint / TypeScript | `0` errors (`8` Fast Refresh warnings) / `0` errors |
| Main JS / CSS bundle | `417.57 kB` raw (`128.93 kB` gzip) / `81.75 kB` raw (`14.34 kB` gzip) |
| Local mobile Lighthouse (median) | Perf `96`, FCP `0.9s`, LCP `2.7s`, TBT `60ms`, CLS `0.011`, A11y `100`, SEO `100`, BP `96` |
| Hero WebP (`768w`) | `33.10 kB` (`-82.6%` vs `189.74 kB` JPG) |
| CI Jobs (`.github/workflows/ci.yml`) | `quality`: PASSED · `secret-scan`: PASSED · `dependency-audit`: FAILED (residual major-only advisories) |
| Backend / Frontend prod audits | Backend prod: `0` · Frontend prod: `3` (`react-router` unreachable in SPA, `zod` unused in `src/`) |
| Verified Real Revenue | **₹0** (real payments disabled) |

### Deployment Summary
- **Production URL:** https://e-commerce-backend-hub.vercel.app (branch `main`, commit `fed1405`)
- **Database:** MongoDB Atlas (live); isolated `MongoMemoryReplSet` for tests & `--mock-payments`/`--mock-ai` scripts.
- **Order Tracking:** REST polling fallback on Vercel; Socket.IO implemented for stateful servers (optional `render.yaml`).

### Honest Limitations (Always Mention Upfront When Asked)
- Real Razorpay payments are **disabled** in production (isolated-mock verified; live Test Mode deferred).
- Persistent production WebSockets are **deferred** (Vercel uses REST polling fallback).
- No RAG, vector database, LangChain, LangGraph, custom LLM training, microservices, or formal WCAG/PCI/differential-privacy certification.
- Residual dependency advisories in locked major versions are documented rather than masked.

### 10 Must-Know Questions (Final 10-Minute Drill)
1. What makes the AI Barista *agentic* instead of a plain chatbot? *(Q9)*
2. How does single-use confirmation + `AgentMutationReceipt` prevent duplicate or unauthorized cart mutations? *(Q12, Q13)*
3. How do you stop Gemini from bypassing a customer's order-history opt-out? *(Q16)*
4. Why keep the AI Business Analyst separate from the customer AI Barista? *(Q18)*
5. How do MongoDB transactions and `statusVersion` protect checkout and cancellations? *(Q46, Q51, Q70)*
6. Why are `InventoryReservation` and `InventoryMovement` separate from `Product`? *(Q45)*
7. What is the customer-analytics differencing risk you mitigated? *(Q56)*
8. What went wrong in the Phase 13.2 CI build and how did you fix it? *(Q72)*
9. How does order tracking work on Vercel vs. stateful servers? *(Q67)*
10. What are the honest production limitations of Sip & Soothe 2.0? *(Q7)*
