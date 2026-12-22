# Payment API

All endpoints return `Cache-Control: private, no-store` (except webhooks which are server-to-server).

## Customer Endpoints

- `GET /api/payments/config` — Public safe status (`enabled`, `mode`, `currency`, `notice`, `disabledReason`). Never returns secrets.
- `POST /api/payments/create-order` — Authenticated. Requires `Idempotency-Key`. Server computes paise amount from MongoDB catalog. Returns `409 PRICE_CHANGED` if `expectedTotalInMinorUnits` drifts.
- `POST /api/payments/verify` — Authenticated. Validates ownership, `providerOrderId`, HMAC signature, and authoritative captured payment status before finalizing a `test_paid` order.
- `GET /api/payments/my-payments` — Authenticated. Lists caller's latest 50 Test Mode payment records.
- `GET /api/payments/:paymentId/status` — Authenticated (owner or admin). Authoritative payment status.
- `POST /api/payments/:paymentId/reconcile` — Authenticated (owner or admin). Reconciles payment against provider state.

## Webhook Endpoint

- `POST /api/payments/webhook/razorpay` — Mounted **before** `express.json()` with `express.raw({ type: "application/json", limit: "256kb" })`. Verifies `x-razorpay-signature`.

## Admin Endpoints

- `GET /api/admin/payments` — Admin RBAC. Lists Test Mode attempts and separated simulated vs. real revenue totals.
- `POST /api/admin/payments/:id/reconcile` — Admin RBAC. Reconciles payment state.
- `POST /api/admin/payments/:id/refund` — Admin RBAC + live DB role check. Requires `confirmTestRefund: true` and idempotent `refundKey`.
