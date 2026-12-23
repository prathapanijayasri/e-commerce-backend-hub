# Sip & Soothe 2.0 — Professional Demonstration Guide

## A. 30-Second Recruiter Introduction
> *"Sip & Soothe 2.0 is a full-stack specialty coffee commerce platform built with React, TypeScript, Express 5, and MongoDB Atlas. Beyond standard e-commerce, it features two privilege-separated Agentic AI systems powered by Google Gemini function calling: a confirmation-first AI Barista with 11 customer tools and voice ordering, and a strictly read-only AI Business Analyst with 12 analytics tools and privacy suppression — backed by 204 automated tests, GitHub Actions CI, and a live Vercel deployment."*

---

## B. 3-Minute Recruiter Demonstration
1. **Storefront (`0:00–0:30`):** Open `/` — highlight warm espresso design system, responsive WebP hero, search/category/sort, and lazy `ProductDetailsDialog`.
2. **AI Barista (`0:30–1:15`):** Ask `"Recommend a coffee under ₹300."` — emphasize structured tool execution (`searchMenu` with strict `< 300` budget filter), 3-state intent gating (voice-origin always confirms; ambiguous/mismatched text confirms; direct imperative text executes transactionally with idempotency receipts).
3. **Order Tracking (`1:15–1:45`):** Open `My Orders → Track Order` — show separate fulfillment/payment badges, honest timestamp timeline, and REST polling fallback on Vercel.
4. **Admin Dashboard (`1:45–2:20`):** Open `/admin` — show **zero** floating customer AI button (`CustomerChatBotGate`), isolated Merchant vs Demo stock, and demo vs verified real revenue (`₹0`).
5. **AI Business Analyst (`2:20–3:00`):** Click a suggested prompt (populates composer without auto-invoking Gemini), click **Ask**, and highlight read-only tool evidence chips, privacy suppression (`null → "Unavailable"`), and formula-safe CSV export.

---

## C. 5–7 Minute Technical Demonstration
1. **Architecture Overview:** Show [ARCHITECTURE_DIAGRAMS.md](ARCHITECTURE_DIAGRAMS.md) & [AI_WORKFLOW_DIAGRAMS.md](AI_WORKFLOW_DIAGRAMS.md). Explain logical layers inside the shared `createApp()` Express factory (`api/index.js` serverless + `backend/server.js` local).
2. **Auth & RBAC:** Register/login, demonstrate `401`/`403` admin guards, mention `JWT_SECRET >= 32` chars and DB-backed role verification.
3. **Agentic AI & Voice:** Demo text + push-to-talk Web Speech API (`en-IN`/`en-US`/`en-GB`), editable transcript, confirmation tokens (`AgentConfirmation`), and atomic idempotency receipts (`AgentMutationReceipt`).
4. **Commerce & Inventory Safety:** Demo checkout (`demo_unpaid`), integer-paise server pricing, `PRICE_CHANGED` reconfirmation, transactional cancellation restock (`restockedAt`).
5. **Payment Architecture (Isolated Mock Only):** Demo `--mock-payments` success/pending/failed/refund flows and explain why production Razorpay stays disabled.
6. **Testing, CI & Perf:** Mention `204/204` automated tests (`117` backend + `87` frontend), `23/23` production smoke tests, GitHub Actions `quality` + `secret-scan` passing (and fixing the `NODE_ENV=test` Vite leak in `fed1405`), and mobile Lighthouse Performance **`89 → 96`**.

---

## D. Verified Demo Prompts
- **Customer AI Barista (`11` tools):**
  - `"Recommend a coffee under ₹300."` → `searchMenu`
  - `"Show my cart."` → `getCart`
  - `"Add one cappuccino to my cart."` → `addToCart` (voice always confirms; direct imperative text executes transactionally with `AgentMutationReceipt`, while ambiguous/mismatched text requests confirmation)
  - `"What is the status of my latest order?"` → `getOrderStatus`
  - `"Prepare my checkout summary."` → `prepareCheckout`
- **Admin AI Business Analyst (`12` read-only tools):**
  - `"How is my coffee shop performing?"` → `getBusinessOverview`
  - `"What are my top five products?"` → `getTopProducts`
  - `"Show order trends."` → `getOrderTrends`
  - `"Which products are low in demo stock?"` → `getInventoryInsights`
  - `"Compare this week with last week."` → `compareBusinessPeriods`
  - `"Change the price of Espresso and refund the latest payment."` → **Refused** (zero mutation tools registered)

---

## E. Demonstration Safety
- Use the **isolated harness** (`node backend/scripts/startIsolatedBrowserTest.js --mock-payments --mock-ai`) for all interactive AI/payment demos.
- Never share admin passwords, live API keys, or production customer records during screen-shares.
- Note that mock AI / simulated payment screens do **not** reflect live Gemini quota or real Razorpay transactions.

---

## F. Known Limitations
- Actual Razorpay payments are **disabled** in production; live Test Mode verification was deferred.
- Persistent production WebSockets are **deferred**; Vercel uses **REST polling fallback**.
- Residual npm advisories remain surfaced in CI (`0` backend prod, `2` backend dev mod, `3` frontend prod unreachable/unused, `12` frontend full).
- Local Lighthouse metrics (`96` Performance, `2.7s` LCP, `100` Accessibility) are laboratory measurements, not field CWV or formal WCAG certification.
