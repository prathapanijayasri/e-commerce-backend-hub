# Razorpay-Ready Payment Architecture (Test Mode Deferred)

Sip & Soothe 2.0 implements a complete, server-authoritative **Razorpay-ready payment architecture** verified end-to-end with an isolated mocked payment lifecycle.

## Final Project Scope

- **Actual Razorpay onboarding / PAN / KYC / Test Mode credentials (Phase 8.2):** **Officially deferred** by project owner decision.
- **Production default state:** `RAZORPAY_ENABLED=false` (payments fail closed; ordinary **Demo Checkout** saving `demo_unpaid` orders remains fully functional).
- **Allowed mode when enabled:** `RAZORPAY_MODE=test` with `rzp_test_*` keys only. Live Mode (`RAZORPAY_MODE=live`) and `rzp_live_*` keys are unconditionally rejected.
- **No external calls in current setup:** Zero real Razorpay API requests, external webhook deliveries, or provider-side refunds have been executed.
- **Inventory isolation:** Test Mode reserves and consumes `Product.demoStock` only; real merchant `Product.stock` is untouched.
- **No raw payment inputs:** No custom card number, CVV, expiry, or UPI PIN forms exist anywhere in the frontend.
- **Isolated browser testing harness:** Run `node backend/scripts/startIsolatedBrowserTest.js` (Mode A: disabled) or `--mock-payments` (Mode B: in-memory mock with real HMAC verification). All mock UI/endpoints are strictly excluded from production builds (`dist/`) and `NODE_ENV=production` servers.
- **Future activation prerequisites:** Set `RAZORPAY_ENABLED=true`, `RAZORPAY_MODE=test`, and valid `rzp_test_*` credentials (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and optionally `RAZORPAY_WEBHOOK_SECRET`) in backend environment configuration only.
