# Sip & Soothe 2.0 — ATS-Friendly Resume Project Descriptions

---

## Recommended Final Entry (Version A — Full-Stack + Agentic AI)

**Sip & Soothe 2.0 — Agentic AI-Powered Coffee Commerce Platform**
*React, TypeScript, Node.js, Express 5, MongoDB Atlas, Google Gemini (`@google/genai`), Tailwind CSS, Vercel*
[GitHub](https://github.com/prathapanijayasri/e-commerce-backend-hub) | [Live Demo](https://e-commerce-backend-hub.vercel.app)

- Architected a full-stack specialty coffee commerce platform using React, TypeScript, Express 5, and MongoDB Atlas with 12 Mongoose models, responsive storefront, persistent cart sync, demo checkout, and a 10-page role-based admin portal.
- Engineered two privilege-separated Agentic AI systems using Google Gemini function calling (23 registered tools): a confirmation-first AI Barista (11 tools, voice ordering) and a read-only AI Business Analyst (12 aggregation tools, privacy suppression).
- Hardened backend reliability with JWT authentication (32+ char production secret), database-backed RBAC, MongoDB transactions, idempotent operations, server-authoritative pricing, and a Razorpay-ready payment architecture verified with isolated mocks.
- Delivered 204 previously verified automated tests (117 backend, 87 frontend), GitHub Actions CI with Gitleaks secret scanning, and local mobile Lighthouse performance improvements from 89 to 96 (FCP 1.5s to 0.9s, LCP 3.7s to 2.7s) via WebP hero variants and lazy chunk splitting.

---

## Version B — Full-Stack / MERN Developer

**Sip & Soothe 2.0 — Full-Stack Coffee Commerce Platform**
*MongoDB, Express 5, React, Node.js, TypeScript, TanStack Query, Tailwind CSS, Vercel*
[GitHub](https://github.com/prathapanijayasri/e-commerce-backend-hub) | [Live Demo](https://e-commerce-backend-hub.vercel.app)

- Developed a full-stack MERN e-commerce application featuring product search, category filtering, numeric sorting, guest-to-authenticated cart merging, demo checkout, order tracking, and a 10-page admin dashboard.
- Built modular REST APIs with Express 5, Mongoose (12 models), Zod validation, Helmet, CORS, rate limiting, and JWT-based authentication with database-backed administrator RBAC.
- Integrated transactional MongoDB inventory management (isolated demo vs. merchant stock), server-authoritative integer-paise pricing, versioned order transitions, and idempotent cancellation restocking.
- Deployed same-origin React SPA and serverless Express API on Vercel with GitHub Actions CI, Gitleaks scanning, and 204 previously verified automated tests (plus 23 user-confirmed production smoke tests).

---

## Version C — Agentic AI / AI Engineering

**Sip & Soothe 2.0 — Dual Agentic AI Commerce System**
*Google Gemini (`@google/genai`), Node.js, Express 5, MongoDB, React, TypeScript, Web Speech API*
[GitHub](https://github.com/prathapanijayasri/e-commerce-backend-hub) | [Live Demo](https://e-commerce-backend-hub.vercel.app)

- Engineered two isolated Agentic AI workflows via Google Gemini function calling with a 3-model fallback chain, Zod argument validation, bounded execution loops, and deterministic fallback summaries on provider failure.
- Implemented an 11-tool Customer AI Barista supporting menu discovery, stock checks, consent-based recommendations, push-to-talk voice ordering, and single-use confirmation tokens (`AgentConfirmation`) with atomic idempotency receipts before cart mutations.
- Built a 12-tool read-only Admin AI Business Analyst grounded in MongoDB aggregations, enforcing live admin RBAC, small-cohort (`< 3`) customer privacy suppression, and strict separation of demo, simulated, and real revenue.
- Validated agent safety boundaries against prompt injection, unauthorized tool calls, and replay attacks within a 204-test automated baseline using deterministic mock AI clients and isolated in-memory replica sets.

---

## Version D — Backend Developer

**Sip & Soothe 2.0 — Transactional Commerce & AI Backend**
*Node.js, Express 5, MongoDB Atlas, Mongoose, JWT, Zod, Socket.IO, Razorpay SDK (mock-verified)*
[GitHub](https://github.com/prathapanijayasri/e-commerce-backend-hub) | [Live Demo](https://e-commerce-backend-hub.vercel.app)

- Designed a modular Express 5 backend (`createApp()` factory shared between local Node and Vercel serverless) backed by 12 Mongoose schemas, strict Zod validation, rate limiting, Helmet, and structured error handling.
- Secured authentication and authorization using `bcryptjs`, JWT with 32-character minimum production secret validation, database-backed admin RBAC, account isolation, and append-only administrative audit logging.
- Implemented MongoDB transactions for order placement, `expectedStatusVersion` fulfillment concurrency, once-only cancellation restocking (`restockedAt`), and isolated demo vs. merchant inventory pools.
- Implemented a Razorpay-ready payment architecture with HMAC signature verification, TTL inventory reservations, webhook deduplication, reconciliation, and partial/full refund accounting verified via isolated mocks (disabled in production), achieving 117/117 passing backend tests.

---

## Version E — Frontend Developer

**Sip & Soothe 2.0 — Responsive Coffee Storefront & Admin SPA**
*React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Radix UI, TanStack Query, Recharts*
[GitHub](https://github.com/prathapanijayasri/e-commerce-backend-hub) | [Live Demo](https://e-commerce-backend-hub.vercel.app)

- Built a responsive specialty coffee storefront and 10-page admin portal using React 18, TypeScript, Tailwind CSS, shadcn/ui, and a semantic espresso-themed design system with 87 previously verified Vitest/RTL tests.
- Implemented account-scoped TanStack Query caching, logout cache cleanup, abort-safe AI requests, optimistic-free admin mutations, and route-level gating that excludes the customer AI widget from admin routes.
- Optimized storefront loading with lazy-loaded routes, Recharts, Socket.IO, and responsive WebP hero imagery (-82.6% mobile payload), improving local mobile Lighthouse performance from 89 to 96 (main JS: 417.57 kB raw / 128.93 kB gzip).
- Enhanced accessibility with luminance-verified WCAG AA contrast tokens (`--success`, `--destructive`, `--info`, `--input`), global `#main-content` skip navigation, Escape-dismissible drawers/dialogs, focus restoration, and reduced-motion support.

---

## Compact Two-Bullet Version (One-Page Resume)

**Sip & Soothe 2.0 — Agentic AI Coffee Commerce Platform** | *React, TypeScript, Node.js, Express 5, MongoDB, Gemini, Tailwind CSS*
[GitHub](https://github.com/prathapanijayasri/e-commerce-backend-hub) | [Live Demo](https://e-commerce-backend-hub.vercel.app)

- Architected a full-stack coffee commerce platform (12 Mongoose models, 10-page RBAC admin portal, demo checkout, order tracking) featuring two isolated Google Gemini Agentic AI systems with 23 controlled tools, confirmation-first cart mutations, voice ordering, and privacy-suppressed analytics.
- Verified reliability with 204 automated tests, transactional MongoDB inventory, GitHub Actions CI + Gitleaks scanning, live Vercel deployment, and local mobile Lighthouse performance improvements from 89 to 96.

---

## Project Descriptions (Short / Portfolio / Application Forms)

### One-Line Description
Sip & Soothe 2.0 is a full-stack coffee commerce platform featuring two privilege-separated Google Gemini Agentic AI systems (23 controlled tools), transactional inventory management, and a role-based admin analytics portal.

### Short Description (40–60 words)
Sip & Soothe 2.0 is a full-stack specialty coffee e-commerce platform built with React, TypeScript, Express 5, and MongoDB Atlas. It integrates two isolated Google Gemini Agentic AI agents—an 11-tool confirmation-first AI Barista with voice ordering and a 12-tool read-only AI Business Analyst—backed by transactional inventory, 204 automated tests, GitHub Actions CI, and Vercel deployment.

### Extended Description (100–150 words)
Sip & Soothe 2.0 is a full-stack specialty coffee commerce platform engineered with React 18, TypeScript, Tailwind CSS, Express 5, and MongoDB Atlas (12 Mongoose models). Beyond a responsive storefront, cart synchronization, demo checkout, order tracking (Socket.IO architecture with REST polling fallback on Vercel), and a 10-page admin portal, it implements two privilege-separated Agentic AI systems using Google Gemini function calling (`@google/genai`). The 11-tool Customer AI Barista handles menu discovery, consent-aware recommendations, and voice ordering behind single-use confirmation tokens and atomic idempotency receipts. The 12-tool read-only Admin AI Business Analyst runs bounded MongoDB aggregations with small-cohort privacy suppression. The codebase enforces database-backed RBAC, server-authoritative pricing, a Razorpay-ready payment architecture (mock-verified, disabled in production), GitHub Actions CI with Gitleaks scanning, 204 previously verified automated tests, and local mobile Lighthouse performance of 96.

---

## ATS Keyword Inventory (Source-Verified Only)

- **Languages:** TypeScript, JavaScript (ES2022+), SQL-free NoSQL (MongoDB Query / Aggregation), HTML5, CSS3
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Radix UI, React Router, TanStack Query, Context API, Recharts, Web Speech API, Responsive Design, Accessibility
- **Backend:** Node.js, Express 5, REST API, MongoDB Atlas, Mongoose, Database Transactions, Aggregation Pipelines, Socket.IO, Serverless Functions
- **Artificial Intelligence:** Agentic AI, Google Gemini (`@google/genai`), Function Calling, Tool Orchestration, Prompt Safety, Human-in-the-Loop Confirmation, Personalized Recommendations, Voice Interfaces
- **Security:** JWT Authentication, bcryptjs, Role-Based Access Control (RBAC), Zod Validation, Helmet, CORS, Rate Limiting, Idempotency, HMAC Signature Verification, Privacy Suppression, Secret Scanning (Gitleaks)
- **Testing & DevOps:** Vitest, React Testing Library, Node.js Test Runner, MongoMemoryReplSet, Integration Testing, ESLint, Git, GitHub Actions, CI/CD, Vercel
- **Performance:** Code Splitting, Lazy Loading, Responsive WebP Images, Font Optimization, Bundle Optimization, Lighthouse

---

## Why Version A Is Recommended
Version A hits the strongest balance for a 4th-year Integrated M.Tech student targeting both **Full-Stack/MERN** and **Agentic AI** internships: it leads with concrete full-stack architecture, highlights the rare 23-tool dual-agent differentiator, proves backend security/transactional rigor, and closes with quantifiable testing and performance evidence—all in 4 tight bullets. Switch to **Version C** for AI-specific roles or **Version D** for backend-heavy roles.
