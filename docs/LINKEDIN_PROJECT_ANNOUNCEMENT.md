# Sip & Soothe 2.0 — LinkedIn Project Announcements

> **Recommended:** Use **Version A (Main Announcement)** for a balanced launch post targeting both Full-Stack/MERN and Agentic AI internship recruiters.

---

## Version A — Main LinkedIn Announcement (Recommended, ~280 words)

Most e-commerce demos stop at a product grid and a simple chat widget. With **Sip & Soothe 2.0**, I wanted to explore what happens when you build a full-stack commerce platform around **two privilege-separated Agentic AI systems** that actually operate within strict backend guardrails.

Sip & Soothe 2.0 is a specialty coffee e-commerce platform combining React, TypeScript, Express 5, and MongoDB Atlas with Google Gemini function calling, role-based administration, and security-conscious engineering.

**What's inside:**
- **Customer AI Barista (11 tools):** Discovers menu items, checks live demo stock, gives consent-aware recommendations, supports push-to-talk voice ordering, and prepares cart changes behind single-use confirmation tokens before mutating state.
- **Admin AI Business Analyst (12 read-only tools):** Runs bounded MongoDB aggregations for trends, top products, inventory insights, and period comparisons—with small-cohort privacy suppression and zero mutation permissions.
- **Commerce & Operations:** Responsive storefront, persistent cart sync, demo checkout (no real payments collected), versioned order tracking (Socket.IO architecture with REST polling fallback on Vercel), and a 10-page admin portal.
- **Payment Architecture:** Razorpay-ready implementation covering HMAC verification, inventory reservations, idempotency, and refunds—verified with isolated mocks and kept disabled in production.

**Engineering highlights:**
- 23 registered AI tools across two isolated agents & 12 Mongoose models
- 204 previously verified automated tests (117 backend, 87 frontend) + 23 user-confirmed production smoke tests
- Local mobile Lighthouse performance improved from 89 to 96 (FCP 1.5s → 0.9s, LCP 3.7s → 2.7s)
- GitHub Actions CI with automated quality checks and Gitleaks secret scanning

Building this deepened my understanding of tool-calling orchestration, confirmation-first AI safety, MongoDB transactions, RBAC, and performance optimization.

I'm currently a 4th-year Integrated M.Tech student at VIT-AP and open to **Full-Stack Development** and **Agentic AI** internship opportunities.

Live Demo: https://e-commerce-backend-hub.vercel.app
GitHub: https://github.com/prathapanijayasri/e-commerce-backend-hub

#FullStackDevelopment #AgenticAI #MERNStack #GoogleGemini #TypeScript #ReactJS #NodeJS #MongoDB #SoftwareEngineering

---

## Version B — Concise Recruiter-Focused Post (~145 words)

Excited to share **Sip & Soothe 2.0**—a full-stack coffee commerce platform built with React, TypeScript, Node.js, Express 5, MongoDB Atlas, and Google Gemini.

Instead of a static chatbot, the app integrates **two isolated Agentic AI agents (23 controlled tools)**:
- An **11-tool AI Barista** for discovery, personalized recommendations, voice ordering, and confirmation-first cart mutations.
- A **12-tool read-only AI Business Analyst** for grounded operational insights with privacy suppression.

Key engineering work includes database-backed RBAC, MongoDB transactions, idempotent operations, a Razorpay-ready payment architecture (mock-verified; disabled in production), REST-polling order tracking on Vercel, **204 previously verified automated tests**, GitHub Actions CI with Gitleaks, and local mobile Lighthouse performance improved from **89 to 96**.

I'm open to **Full-Stack** and **Agentic AI** internship roles—feedback is always welcome!

Live Demo: https://e-commerce-backend-hub.vercel.app
GitHub: https://github.com/prathapanijayasri/e-commerce-backend-hub

#FullStackDeveloper #AgenticAI #MERN #TypeScript #GeminiAI #OpenToWork #Internships

---

## Version C — Technical Agentic AI Post (~210 words)

A conventional chatbot generates text. An **Agentic AI** system reasons over structured tools, respects authorization boundaries, and grounds every response in verified application state.

In **Sip & Soothe 2.0**, I implemented two strictly separated Google Gemini function-calling agents (`@google/genai`) with **23 registered tools**:

1. **Customer AI Barista (11 tools):** Uses a bounded server-side loop with a 3-model fallback chain and Zod argument validation. Read-only tools (`searchMenu`, `checkStock`, `recommendDrink`) execute directly with opt-in consent enforcement. Mutating tools (`addToCart`, `updateCart`, `removeFromCart`) never execute blindly—they issue single-use `AgentConfirmation` tokens and atomic `AgentMutationReceipt` idempotency records before modifying the cart. Voice ordering (Web Speech API) follows the exact same confirmation path.
2. **Admin AI Business Analyst (12 read-only tools):** Verifies live database admin RBAC before every call, runs bounded MongoDB aggregations, applies small-cohort (`< 3`) privacy suppression, and keeps demo, simulated, and real revenue strictly separated. Deterministic fallback summaries handle provider failures cleanly.

Neither agent can autonomously place orders, charge cards, or issue refunds.

Backed by 12 Mongoose models, 204 previously verified automated tests, and a live Vercel deployment (demo checkout active; payments disabled).

Live Demo: https://e-commerce-backend-hub.vercel.app
GitHub: https://github.com/prathapanijayasri/e-commerce-backend-hub

#AgenticAI #AIEngineering #FunctionCalling #GoogleGemini #TypeScript #NodeJS #FullStackEngineering

---

## LinkedIn Featured / Projects Section

- **Title:** Sip & Soothe 2.0 — Agentic AI Coffee Commerce Platform
- **Description (54 words):** Full-stack specialty coffee e-commerce platform built with React, TypeScript, Express 5, and MongoDB Atlas. Integrates two isolated Google Gemini Agentic AI systems (11-tool confirmation-first AI Barista with voice ordering and 12-tool read-only AI Business Analyst), transactional inventory, RBAC, 204 previously verified automated tests, GitHub Actions CI, and Vercel deployment.
- **Live Demo:** https://e-commerce-backend-hub.vercel.app
- **GitHub:** https://github.com/prathapanijayasri/e-commerce-backend-hub

---

## Publication Accuracy Checklist
- Payments described as **Razorpay-ready / mock-verified / disabled in production** (never live).
- Order tracking distinguishes **Socket.IO architecture** from **production REST polling**.
- Lighthouse scores labeled as **local laboratory measurements**.
- Automated tests labeled as **204 previously verified tests**.
- No unimplemented claims (no RAG, LangChain, fine-tuning, zero vulnerabilities, formal WCAG/PCI certification, or invented user/revenue metrics).
- Do not call the repository open-source licensed (no `LICENSE` file exists).
