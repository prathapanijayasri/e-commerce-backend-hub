# Inventory Reservations

- Test Mode payments reserve `Product.demoStock` only; `Product.stock` is untouched.
- Default TTL: 15 minutes (`PAYMENT_RESERVATION_TTL_MINUTES`, bounded to 5–60 minutes).
- States: `active`, `consumed`, `released`, `expired`, `reconciliation_required`.
- No MongoDB TTL auto-delete index is used, ensuring reservation history and auditability are preserved.
- `reserveDemoStockTransactional` performs conditional `$inc` checks to prevent overselling under concurrent requests.
- Provider 4xx order-creation rejections release the reservation immediately.
- Expired reservations are released back to `demoStock` by `reconcileExpiredReservations`.
- Late captures arriving after reservation expiry are flagged `reconciliation_required` rather than overselling `demoStock`.
- Every stock mutation records an `InventoryMovement` entry (`payment_reservation`, `payment_reservation_consumed`, `payment_reservation_release`, `payment_reservation_expired`).
