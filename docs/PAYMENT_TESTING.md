# Payment Testing

## Automated Suites

- Backend (`backend/tests/phase8_payments.test.js`): runs against an isolated `MongoMemoryReplSet` with a deterministic mocked Razorpay client and synthetic `crypto.randomBytes` secrets. No real Razorpay API calls or production Atlas writes occur.
- Frontend (`src/test/phase8Payments.test.tsx`): validates disabled default state, Test Mode notice, Demo Checkout preservation, authoritative `PaymentStatus` view, `AdminPayments` real-revenue separation (`₹0`), and absence of raw card/CVV/UPI PIN forms.
- Regression (`src/test/securityFlows.test.tsx`): updated to wrap `<Checkout />` with `QueryClientProvider` and verify `Demo Mode · No Real Payment` / `demo_unpaid`.

## Live Test Mode Verification

- **Manual browser verification completed by project owner:** 47/47 checks passed (Stage A: 13/13, Stage B: 10/10, Stage C: 24/24) against the isolated `MongoMemoryReplSet` harness (`backend/scripts/startIsolatedBrowserTest.js`).
- **Actual Razorpay Test Mode verification (Phase 8.2):** **Deferred by project owner decision** (no Razorpay account, PAN/KYC, or credentials configured). External Checkout JS, live webhook delivery, and provider-side refunds remain **unverified**.
- **Production mock exclusion:** Verified zero mock references in `dist/` and `createApp()` ignores `beforeNotFound` / `mockGateway` when `NODE_ENV=production`.
- **Known dev-only dependency advisories:** `npm --prefix backend audit --omit=dev` reports **0** vulnerabilities. Full audit (including devDependencies) retains 3 non-production advisories (`nodemon` -> `minimatch` / `brace-expansion`).
