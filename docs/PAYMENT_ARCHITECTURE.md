# Payment Architecture

## Components

- `backend/config/paymentConfig.js` — fails-closed Test Mode configuration validator.
- `backend/models/Payment.js` — immutable `mode: "test"` payment lifecycle ledger with partial unique indexes on `providerOrderId` and `providerPaymentId`.
- `backend/models/PaymentEvent.js` — unique `(provider, providerEventId)` webhook deduplication log.
- `backend/models/InventoryReservation.js` — explicit `active`, `consumed`, `released`, `expired`, and `reconciliation_required` reservations (no TTL auto-deletion).
- `backend/services/payments/razorpayClient.js` — thin official Razorpay SDK adapter + HMAC-SHA256 verification and error redaction.
- `backend/services/payments/inventoryReservationService.js` — transactional `demoStock` reserve/consume/release.
- `backend/services/payments/paymentOrderService.js` — server-authoritative order creation and callback verification.
- `backend/services/payments/paymentVerificationService.js` — single shared capture-finalization transaction creating `test_paid` orders and emitting post-commit Socket.IO updates.
- `backend/services/payments/paymentReconciliationService.js` — manual/scheduled reconciliation and expired reservation sweep.
- `backend/services/payments/paymentWebhookService.js` — raw-body HMAC verification, deduplication, and out-of-order protection.
- `backend/services/payments/paymentRefundService.js` — admin-only, DB-checked Test Mode refund workflow.

## Checkout Separation

1. External Razorpay API calls never run inside a MongoDB transaction.
2. Demo Checkout (`demo_unpaid`) and Razorpay Test Mode (`test_paid`) remain strictly separate from real revenue metrics.
