# Analytics Metric Definitions

Centralized in `backend/services/analytics/analyticsMetricDefinitions.js`:
- **Demo Order Value (`INR`)**: Non-cancelled `demo_unpaid` orders from stored minor-unit snapshots. **NOT real revenue.**
- **Verified Paid Revenue (`INR`)**: Non-cancelled orders with `paymentStatus: "paid"`. Zero unless live verified records exist.
- **Legacy Unknown Orders**: Historical orders missing `status`/`paymentStatus`; excluded from status and cancellation rates.
- **Cancellation Rate (`%`)**: `cancelled / eligible_orders_with_known_status` (`null` when denominator is 0).
- **Profit**: Unavailable — `"Profit cannot be calculated because cost-of-goods data is unavailable."`
- **Period Comparison % Change**: `null` when previous period baseline is `0` (never `Infinity` or fabricated `100%`).
