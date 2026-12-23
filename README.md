<div align="center">

# Sip &amp; Soothe 2.0

**Agentic AI-Powered Intelligent Coffee Commerce Platform**

A full-stack specialty coffee e-commerce application combining React, TypeScript, Express 5, MongoDB Atlas, confirmation-first Agentic AI (`@google/genai`), voice ordering, order tracking, a Razorpay-ready payment architecture, and a read-only AI Business Analyst.

[Live Demo](https://e-commerce-backend-hub.vercel.app) · [GitHub Repository](https://github.com/prathapanijayasri/e-commerce-backend-hub) · [Technical Audit](docs/PHASE14_PROJECT_AUDIT.md)

![React](https://img.shields.io/badge/React-18.3-2B1810?style=flat-square&logo=react&logoColor=C68B59)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-2B1810?style=flat-square&logo=typescript&logoColor=C68B59)
![Node.js](https://img.shields.io/badge/Node.js-22-2B1810?style=flat-square&logo=nodedotjs&logoColor=C68B59)
![Express](https://img.shields.io/badge/Express-5.2-2B1810?style=flat-square&logo=express&logoColor=C68B59)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas%20%2F%20Mongoose-2B1810?style=flat-square&logo=mongodb&logoColor=C68B59)
![Google Gemini](https://img.shields.io/badge/Google%20Gemini-%40google%2Fgenai-2B1810?style=flat-square&logo=googlegemini&logoColor=C68B59)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-3.4-2B1810?style=flat-square&logo=tailwindcss&logoColor=C68B59)
![Vercel](https://img.shields.io/badge/Deployed-Vercel-2B1810?style=flat-square&logo=vercel&logoColor=C68B59)

</div>

---

## Table of Contents

- [Project Overview](#project-overview)
- [Project Highlights](#project-highlights)
- [Live Demo](#live-demo)
- [Key Features](#key-features)
- [Why This Is Agentic AI](#why-this-is-agentic-ai)
- [AI Tool Registry](#ai-tool-registry)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Database Design](#database-design)
- [Security and Privacy](#security-and-privacy)
- [Project Structure](#project-structure)
- [Local Installation and Setup](#local-installation-and-setup)
- [Environment Variables](#environment-variables)
- [Testing](#testing)
- [Performance and Accessibility](#performance-and-accessibility)
- [CI/CD and Deployment](#cicd-and-deployment)
- [Production Availability and Known Limitations](#production-availability-and-known-limitations)
- [Technical Documentation](#technical-documentation)
- [Developer](#developer)
- [License](#license)

---

## Project Overview

Conventional e-commerce apps rely on static search forms and rigid chatbot widgets that cannot safely act on real inventory, carts, or analytics. **Sip & Soothe 2.0** pairs a specialty coffee storefront with **two privilege-separated Agentic AI systems** orchestrated through Google Gemini function calling:

- **Customer AI Barista** — discovers menu items, checks live demo stock, gives consent-aware recommendations, and prepares cart updates behind single-use confirmation tokens.
- **Admin AI Business Analyst** — answers natural-language operational questions using 12 strictly read-only MongoDB aggregation tools with small-cohort privacy suppression.

The project demonstrates production-oriented full-stack engineering: transactional inventory, database-backed RBAC, idempotent mutations, automated testing, secret scanning, and measurable performance optimization.

## Project Highlights

- **23 registered AI tools** across two isolated agents (`11` customer Barista + `12` read-only admin Analyst).
- **12 Mongoose models** with MongoDB transactions for orders, stock adjustments, reservations, and refunds.
- **204 previously verified automated tests** (`117/117` backend across `29` suites + `87/87` frontend across `21` files).
- **23 user-confirmed production smoke tests** on the live Vercel deployment.
- **Mobile Lighthouse Performance: `89 → 96`** (local lab median; FCP `1.5s → 0.9s`, LCP `3.7s → 2.7s`, Accessibility `100`).
- **Main JS bundle: `417.57 kB` raw / `128.93 kB` gzip** with lazy-loaded admin, analytics, Recharts, and Socket.IO chunks.
- **Razorpay-ready payment architecture** verified against isolated mocks (actual payments disabled in production).
- **Automated CI (`quality` + `secret-scan` passing)** on GitHub Actions with Gitleaks redaction.

## Live Demo

**Application URL:** https://e-commerce-backend-hub.vercel.app

Guests can browse the 12-product coffee catalog, use search/filtering/sorting, inspect product details, manage a guest cart, register/log in, explore preferences, and place **demo orders**.

> **Important:** Actual payment processing is **disabled** in production. Demo checkout collects **no real money**, and no administrator or private test credentials are published here.

## Key Features

### Customer Experience
- Responsive specialty coffee storefront with optimized WebP hero imagery (`-82.6%` mobile vs JPEG).
- Search, category filtering, numeric sorting, and lazy-loaded `ProductDetailsDialog`.
- Guest and authenticated persistent carts with idempotent merge and sync retry states.
- Server-authoritative integer-paise demo checkout with `PRICE_CHANGED` protection.
- Order history, order tracking timeline, and opt-in customer preferences.

### Agentic AI Barista
- Natural-language menu discovery, product details, and stock checks.
- Consent-aware personalized drink recommendations.
- Tool-based cart reads and confirmation-first cart mutations.
- Order history/status lookup and checkout preparation (never places orders or pays).
- Excluded automatically on all `/admin/*` routes via `CustomerChatBotGate`.

### Personalized Recommendations
- Opt-in dietary, flavor, caffeine, and budget profiles.
- Separate opt-in order-history consent; history opt-out enforced request-wide.
- Deterministic fallback ranking; preference reset preserves historical orders.

### Voice Assistant
- Push-to-talk Web Speech API (`en-IN`, `en-US`, `en-GB`) with editable transcripts.
- 20-second listening timeout, opt-in speech synthesis, and unmount cleanup (`abort()` / `cancel()`).
- Enforces the same confirmation-first flow as text chat.

### Admin Dashboard (`10` Pages)
- Overview, Products (create/edit/archive), Orders (`expectedStatusVersion`), Inventory (isolated `stock` vs `demoStock`), Customers (privacy-conscious), Payments, Analytics, AI Business Analyst, Audit Logs, and Settings.

### Order Tracking
- Lifecycle: `placed → confirmed → preparing → ready_for_pickup → completed` (plus `cancelled`).
- Honest missing-timestamp fallback (`"Completed — time unavailable"`) and legacy-order protection.
- Socket.IO room-authorized real-time architecture with **REST polling fallback** on Vercel serverless.

### Payment Architecture
- Razorpay-ready Test Mode service: HMAC signature verification, idempotency, inventory reservations, raw-body webhooks, reconciliation, partial/full refunds, and strict separation of `demo_unpaid`, `test_paid`, `test_refunded`, and verified real revenue.
- **Verified using isolated mocks only** — actual Razorpay activation is deferred.

## Why This Is Agentic AI

Instead of returning unconstrained text from a single prompt, both agents execute a bounded, server-controlled loop:

```text
User request
  → Gemini reasoning & tool selection (@google/genai, fallback chain)
  → Zod input validation
  → Server-side authentication & RBAC check
  → Single-use confirmation (required for cart mutations)
  → Authoritative backend service execution
  → Structured tool result
  → Grounded AI response (with deterministic fallback on provider failure)
```

Agents cannot bypass RBAC, invent prices, place orders, process payments, issue refunds, or mutate admin data.

## AI Tool Registry

### Customer AI Barista — `11` Tools

| Tool | Purpose | Access | Mutates State? |
|---|---|---|---|
| `searchMenu` | Search active canonical coffee menu | Public | No |
| `getProductDetails` | Retrieve product attributes & honest allergens | Public | No |
| `checkStock` | Check demo pool stock availability | Public | No |
| `recommendDrink` | Consent-aware personalized recommendations | Public / Auth | No |
| `getCart` | Inspect authenticated customer cart | Auth | No |
| `addToCart` | Add drink to cart | Auth | **Yes** (confirmation required) |
| `updateCart` | Update cart item quantity | Auth | **Yes** (confirmation required) |
| `removeFromCart` | Remove item from cart | Auth | **Yes** (confirmation required) |
| `getOrderHistory` | Fetch customer order history | Auth | No |
| `getOrderStatus` | Fetch ownership-verified order status | Auth | No |
| `prepareCheckout` | Summarize cart for checkout (no payment) | Auth | No |

### Admin AI Business Analyst — `12` Read-Only Tools

`getBusinessOverview` · `getOrderTrends` · `getTopProducts` · `getCategoryPerformance` · `getInventoryInsights` · `getPeakOrderingHours` · `getCustomerInsights` · `getCustomerRetention` · `getProductCombinations` · `compareBusinessPeriods` · `getFulfillmentInsights` · `getCancellationInsights`

All 12 tools require database-backed `admin` role verification, enforce small-cohort (`< 3`) and complementary privacy suppression, and have zero mutation capability. See [docs/PHASE14_AI_TOOL_REGISTRY.md](docs/PHASE14_AI_TOOL_REGISTRY.md) for full schemas and safeguards.

## Technology Stack

| Layer | Technology | Role |
|---|---|---|
| Frontend | React `18.3`, TypeScript `5.8`, Vite `5.4` | SPA, type safety, code-split bundling |
| Styling & UI | Tailwind CSS `3.4`, shadcn/ui, Radix UI, Lucide | Accessible design system & primitives |
| Routing & Data | React Router `6.30`, TanStack Query `5.83`, Recharts `2.15` | Navigation, account-scoped caching, lazy charts |
| Voice | Web Speech API (`SpeechRecognition` / `SpeechSynthesis`) | Push-to-talk input & opt-in speech output |
| Backend | Node.js `22`, Express `5.2` | REST API & shared `createApp()` factory |
| Database | MongoDB Atlas, Mongoose `9.x` | Document store, aggregations, transactions |
| AI | `@google/genai` | Gemini function calling (`gemini-3.5-flash-lite` → `gemini-3.5-flash` → `gemini-flash-latest`) |
| Auth & Security | JWT, `bcryptjs`, `zod`, `helmet`, `cors`, `express-rate-limit` | Authentication, RBAC, validation, hardening |
| Payments & Realtime | `razorpay` (disabled), `socket.io` / `socket.io-client` | Mock-verified payment service & order tracking |
| Testing & CI | Node test runner, Vitest, RTL, `MongoMemoryReplSet`, GitHub Actions, Gitleaks | Isolated automated QA, CI, secret scanning |
| Deployment | Vercel (`vercel.json` + `api/index.js`), optional `render.yaml` | Same-origin serverless API + static SPA |

## System Architecture

```mermaid
flowchart TB
  CLIENT["React 18 + TypeScript SPA (Customer Storefront · Admin Portal · AI & Voice UI)"]
  VERCEL["Vercel Same-Origin Routing (dist/ + /api/index.js Serverless Express 5)"]
  SVC["Auth / RBAC · Commerce · Inventory · Analytics · Payment Services"]
  AI["Customer AI Barista (11 Tools) & Admin AI Analyst (12 Read-Only Tools)"]
  MONGO[("MongoDB Atlas (12 Mongoose Models)")]
  GEMINI["Google Gemini (@google/genai)"]
  RZP["Razorpay SDK (Disabled in Prod — Mock-Verified)"]

  CLIENT -->|"HTTPS /api/*"| VERCEL
  VERCEL --> SVC
  VERCEL --> AI
  SVC --> MONGO
  AI --> SVC
  AI --> GEMINI
  SVC -.->|"Disabled"| RZP
```

For full diagrams (ER, Checkout/Payments, Order Tracking, CI/CD, AI Barista, AI Analyst, and Voice Ordering), see:
- [System Architecture Diagrams](docs/ARCHITECTURE_DIAGRAMS.md)
- [AI & Voice Workflow Diagrams](docs/AI_WORKFLOW_DIAGRAMS.md)

## Database Design

| Model | Responsibility |
|---|---|
| `User` | Customer and admin accounts with `bcryptjs` password hashes |
| `Product` | Canonical coffee catalog, minor-unit prices, isolated `stock` & `demoStock` |
| `Cart` | Persistent authenticated shopping carts |
| `Order` | Historical snapshot items, totals, `statusVersion`, `statusHistory`, legacy flags |
| `CustomerPreference` | Opt-in taste/budget preferences & history consent |
| `AgentConfirmation` | Single-use server-bound confirmation tokens for AI mutations |
| `AgentMutationReceipt` | Atomic idempotency receipts for executed AI mutations |
| `AdminAuditLog` | Append-only admin action log (`product`, `inventory`, `order`, `security`) |
| `InventoryMovement` | Audit trail of stock increases, decreases, and cancellations |
| `InventoryReservation` | TTL-backed reservations for simulated payment attempts |
| `Payment` | Test Mode payment state, captured/refunded minor-unit accounting |
| `PaymentEvent` | Deduplicated webhook/event processing history |

## Security and Privacy

- **Authentication & RBAC:** `JWT_SECRET` production validation (`>= 32` chars, placeholder rejection), `bcryptjs` hashing, database-backed admin role checks.
- **API Hardening:** `zod` validation, `helmet`, strict CORS, rate limiting, `no-store` private responses.
- **Integrity:** Server-authoritative integer-paise pricing, MongoDB transactions, idempotency keys, `expectedStatusVersion` concurrency protection, once-only cancellation restock.
- **AI & Privacy:** Single-use confirmation tokens, account-scoped query caches, logout cache cleanup, opt-in recommendation consent, small-cohort (`< 3`) & complementary analytics suppression, formula-safe CSV exports.
- **CI Security:** Gitleaks history scanning (`0` leaks across committed history) and CI `dist/` check ensuring zero dev-only artifacts or `jsxDEV`.

*This project does not claim formal WCAG 2.2 AA certification, PCI compliance, or zero total npm advisories.*

## Project Structure

```text
e-commerce-backend-hub-main/
├── .github/workflows/ci.yml      # GitHub Actions CI (quality, secret-scan, dependency-audit)
├── api/index.js                  # Vercel serverless Express entry point
├── backend/
│   ├── ai/                       # Barista agent (11 tools) & businessAnalyst (12 tools)
│   ├── config/                   # db.js, env.js
│   ├── data/catalog.js           # Canonical 12-product coffee catalog
│   ├── middleware/               # auth.js, validate.js
│   ├── models/                   # 12 Mongoose schemas
│   ├── realtime/                 # Socket.IO server & auth
│   ├── routes/                   # 11 Express route modules
│   ├── scripts/                  # Isolated harness, migrations, promoteAdmin
│   ├── services/                 # Commerce, admin, analytics, payment services
│   └── tests/                    # 12 Node test runner suites
├── docs/                         # Technical, security, UI, and Phase 14 docs
├── src/
│   ├── assets/                   # Product images & responsive WebP hero variants
│   ├── components/               # Storefront, ChatBot, Voice, Admin, Design System
│   ├── context/                  # CartContext
│   ├── hooks/                    # Admin, Analyst, Payments, Tracking, Voice hooks
│   ├── layouts/AdminLayout.tsx   # Espresso admin workspace shell
│   ├── pages/                    # Customer routes & 10 admin pages
│   ├── realtime/                 # Lazy Socket.IO client & types
│   └── test/                     # 21 Vitest + RTL test files
├── render.yaml                   # Optional Render backend/frontend blueprint
├── vercel.json                   # Vercel rewrites & SPA fallback
└── vite.config.ts                # Vite config (loopback-only dev host 127.0.0.1)
```

## Local Installation and Setup

### Prerequisites
- Node.js `22.x` and npm
- MongoDB Atlas URI (or use the zero-config isolated in-memory harness below)
- Optional: Google Gemini API key for live AI responses

### Quick Start
```bash
git clone https://github.com/prathapanijayasri/e-commerce-backend-hub.git
cd e-commerce-backend-hub

# Install frontend and backend dependencies reproducibly
npm ci
npm --prefix backend ci

# Configure backend/.env using the variable names below (never commit secrets)

# Terminal 1 — Start backend (http://localhost:5001)
npm run backend

# Terminal 2 — Start frontend (http://127.0.0.1:8080)
npm run dev
```

Verify backend health: `http://localhost:5001/api/health`

### Zero-Config Isolated Harness (No `.env` or Atlas Required)
```bash
# Mode A: Demo Checkout only
node backend/scripts/startIsolatedBrowserTest.js

# Mode B: Mocked AI Barista + AI Business Analyst (0 live Gemini calls)
node backend/scripts/startIsolatedBrowserTest.js --mock-ai

# Mode C: Mocked Razorpay Test Mode (0 external payment calls)
node backend/scripts/startIsolatedBrowserTest.js --mock-payments
```

## Environment Variables

| Variable | Scope | Required | Example / Notes |
|---|---|---|---|
| `MONGO_URI` | Backend | Yes (live) | `mongodb+srv://<user>:<password>@<cluster>/sip-and-soothe` |
| `JWT_SECRET` | Backend | Yes (live) | Random secret, **minimum 32 characters** in production |
| `GEMINI_API_KEY` | Backend | Optional | Required only for live AI Barista & AI Analyst calls |
| `PORT` | Backend | Optional | `5001` (default) |
| `CORS_ORIGINS` | Backend | Optional | Comma-separated allowed origins |
| `REALTIME_ENABLED` | Backend | Optional | `"true"` / `"false"` (Socket.IO on persistent hosts) |
| `RAZORPAY_ENABLED` | Backend | Optional | Keep `"false"` in production (actual payments deferred) |
| `RAZORPAY_MODE` | Backend | Optional | `"test"` (live mode rejected by design) |
| `VITE_API_URL` | Frontend | Optional | Leave unset on same-origin Vercel; `http://localhost:5001` locally |
| `VITE_SOCKET_URL` | Frontend | Optional | Optional separate persistent WebSocket URL |
| `VITE_REALTIME_ENABLED` | Frontend | Optional | `"true"` / `"false"` |

> Never expose `MONGO_URI`, `JWT_SECRET`, or `GEMINI_API_KEY` via `VITE_`-prefixed variables.

## Testing

Previously verified baseline: **`204 / 204` automated tests** (`117/117` backend across `29` suites + `87/87` frontend across `21` files) and **`23 / 23` user-confirmed production smoke tests**.

```bash
npm --prefix backend test          # Isolated MongoMemoryReplSet backend tests
npm test                           # Single-run Vitest frontend tests
npm run lint                       # ESLint (0 errors, 8 existing Fast Refresh warnings)
npx tsc -p tsconfig.app.json --noEmit
npm run build                      # Production Vite build
```

## Performance and Accessibility

Local **mobile Lighthouse** laboratory results (3-run median, production preview):
- **Performance:** `89 → 96`
- **FCP:** `1.5s → 0.9s`
- **LCP:** `3.7s → 2.7s` (slightly above `2.5s` target)
- **TBT:** `60ms` · **CLS:** `0.011` · **Accessibility:** `100` · **SEO:** `100`
- **Main JS bundle:** `417.57 kB` raw / `128.93 kB` gzip (`Recharts`, `Socket.IO`, and admin routes lazy-loaded)

Implemented improvements: responsive WebP hero (`33.10 kB` at `768w`), trimmed non-blocking Google Fonts, luminance-verified AA contrast tokens, global `#main-content` skip link, `Escape`-dismissible drawers/dialogs, and `prefers-reduced-motion` support. *(These are local laboratory measurements, not production field Core Web Vitals or formal WCAG certification.)*

## CI/CD and Deployment

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on `push`/`pull_request` to `main` and `workflow_dispatch` with least-privilege permissions (`contents: read`):
- **`quality` (Test, Lint, Typecheck & Build):** **Passed** (includes `NODE_ENV=production` build and `dist/` dev-artifact check).
- **`secret-scan` (Gitleaks):** **Passed** (`0` leaks).
- **`dependency-audit` (`npm audit`):** **Failed** due to documented residual major-only advisories (no `|| true` suppression).

Deployed on Vercel using same-origin `/api/*` serverless routing (`vercel.json` + `api/index.js`). GitHub Actions does not automatically gate Vercel deploys unless enforced externally.

## Production Availability and Known Limitations

| Area | Status | Notes |
|---|---|---|
| Storefront, Auth, Cart, Demo Checkout, Orders, Admin | Live | Deployed on Vercel |
| AI Barista (`11`) & AI Analyst (`12`) | Live | Requires `GEMINI_API_KEY` |
| Order Tracking | Live (REST polling) | Persistent production WebSockets deferred |
| Razorpay Payment Architecture | **Disabled in prod** | Mock-verified only; live Test Mode deferred |
| Dependency Advisories | Open (documented) | `0` backend prod, `2` backend dev mod, `3` frontend prod (unreachable/unused), `12` frontend full |
| Privacy & Accessibility | Verified internally | Not formal differential privacy or formal WCAG certification |

## Technical Documentation

- [Demo Guide](docs/DEMO_GUIDE.md) · [System Diagrams](docs/ARCHITECTURE_DIAGRAMS.md) · [AI Workflow Diagrams](docs/AI_WORKFLOW_DIAGRAMS.md)
- [Project Audit](docs/PHASE14_PROJECT_AUDIT.md) · [Feature Inventory](docs/PHASE14_FEATURE_INVENTORY.md) · [AI Tool Registry](docs/PHASE14_AI_TOOL_REGISTRY.md) · [Portfolio Evidence](docs/PHASE14_PORTFOLIO_EVIDENCE.md)
- [CI/CD Guide](docs/CI_CD.md) · [Phase 12 Security Report](docs/PHASE12_DEPENDENCY_SECURITY_REPORT.md) · [Phase 12 Limitations](docs/PHASE12_KNOWN_LIMITATIONS.md)
- [Lighthouse Optimization](docs/LIGHTHOUSE_PERFORMANCE_OPTIMIZATION.md) · [Contrast Report](docs/ACCESSIBILITY_CONTRAST_REPORT.md) · [Design System](docs/DESIGN_SYSTEM.md)
- [Voice Architecture](docs/VOICE_ARCHITECTURE.md) · [Payment Architecture](docs/PAYMENT_ARCHITECTURE.md) · [Order Tracking](docs/ORDER_TRACKING.md) · [Admin Analytics](docs/ADMIN_ANALYTICS.md)

## Developer

**Jayasri Prathapani**

4th Year Integrated M.Tech Student — VIT-AP

Interests: Full-Stack Development · Agentic AI · AI Engineering · Java, DSA & OOP · Python

GitHub: https://github.com/prathapanijayasri

## License

No `LICENSE` file is currently included in this repository.
