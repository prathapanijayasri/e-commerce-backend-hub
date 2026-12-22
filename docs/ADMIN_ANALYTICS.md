# Admin Analytics & Metric Definitions (`docs/ADMIN_ANALYTICS.md`)

- **Business timezone:** `Asia/Kolkata` (IST, UTC+05:30).
- **Verified Revenue:** Sum of `totalInMinorUnits / 100` for non-cancelled orders where `paymentStatus === "paid"`. Displays `₹0` while no verified payment gateway is enabled.
- **Demo Order Value:** Sum of non-cancelled orders where `paymentStatus === "demo_unpaid"`. Always displayed separately from Verified Revenue.
- **Average Verified Order Value:** `verifiedRevenue / verifiedPaidOrders` (`0` when `verifiedPaidOrders === 0`).
- **Active Canonical Products:** Products with `status === "active"` and non-empty `productCode` (excludes legacy non-coffee records such as `iPhone 15`).
- **Historical snapshots:** Order analytics use order-time `items` and `totalInMinorUnits` snapshots, never current product prices.
