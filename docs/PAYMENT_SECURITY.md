# Payment Security

- **Fail-closed Test Mode:** Rejects `RAZORPAY_MODE !== "test"`, `rzp_live_*` key IDs, missing secrets, and placeholder values.
- **Server-authoritative pricing:** Amounts and currencies are calculated strictly on the server in integer paise from MongoDB product records. Client totals are ignored except to detect `PRICE_CHANGED` drift.
- **Constant-time HMAC verification:** `crypto.timingSafeEqual` verifies both checkout callback signatures (`order_id|payment_id`) and raw-body webhook signatures.
- **Idempotency:** Unique `(userId, idempotencyKey)` enforces replay safety and returns `409 IDEMPOTENCY_CONFLICT` on mismatched payloads.
- **Ownership isolation:** Non-owners receive `404 PAYMENT_NOT_FOUND` on status, reconcile, and verify endpoints.
- **RBAC:** Refunds re-verify `role === "admin"` against MongoDB on every request.
- **Secret hygiene:** Errors are redacted (`rzp_test_*`, `rzp_live_*`, bearer tokens, signatures) and secrets are never logged or returned.
- **No raw payment inputs:** No card, CVV, expiry, or UPI PIN forms exist in the app.
- **Unified Test Mode config guard:** `paymentConfigOverride` is forwarded into webhook, payment, and admin routes so disabled or invalid configuration rejects operations before any provider call.
