# Payment Refunds (Test Mode Only)

- Refunds are restricted to authenticated administrators verified live against MongoDB (`role === "admin"`).
- Only `mode: "test"` payments in `captured`, `partially_refunded`, or `refund_pending` state are eligible.
- Requires explicit `confirmTestRefund: true` and an idempotent `refundKey`.
- Supports full and partial refunds in integer paise, rejecting amounts above the remaining refundable balance.
- Replayed `refundKey` requests return the recorded refund without invoking the provider again.
- Order payment statuses map to `test_refund_pending`, `test_partially_refunded`, or `test_refunded`.
- Refund status is strictly separated from fulfillment status and does **not** automatically restock inventory.
- Concurrent partial/full refund protection: refund intent is validated and persisted inside a MongoDB transaction summing both `refundedAmountInMinorUnits` and active `pending` / `reconciliation_required` refund intents before invoking the provider.
- Reusing a `refundKey` with a different refund amount returns `409 IDEMPOTENCY_CONFLICT`.
- Step 3 uses atomic `$inc` on `refundedAmountInMinorUnits` to avoid lost updates under concurrency.
