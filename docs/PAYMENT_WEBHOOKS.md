# Payment Webhooks

- Endpoint: `POST /api/payments/webhook/razorpay`
- Mounted before `express.json()` in `backend/app.js` using `express.raw({ type: "application/json", limit: "256kb" })`.
- Signature header: `x-razorpay-signature` verified against the raw byte buffer with `RAZORPAY_WEBHOOK_SECRET`.
- Event deduplication: `PaymentEvent` enforces a unique `(provider, providerEventId)` index (falling back to a SHA-256 hash of the raw body if no header is supplied).
- Supported events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`.
- Out-of-order safety: `payment.failed` cannot regress an already captured/refunded payment or order; the failed attempt ID is recorded in `failedAttemptIds`.
- Capture authority: `finalizeCapturedPayment` re-fetches authoritative payment details via the client adapter when available before finalizing.
