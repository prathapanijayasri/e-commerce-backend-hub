# Admin Analytics UI Transformation (Phase 10.5)

## Key Updates
- `src/pages/admin/Analytics.tsx` migrated to `PageHeading`, `LoadingState`, `ErrorState`, `surface-card`, `numeric-tabular`, and semantic CSS chart tokens (`hsl(var(--chart-1..5))`, `hsl(var(--primary))`, `hsl(var(--warning))`, `hsl(var(--border))`).
- Added `role="img"` and descriptive `aria-label` attributes to chart containers, disabled chart animations (`isAnimationActive={false}`) for reduced-motion friendliness, and preserved finite-dimension container sizing.
- `src/components/admin/AnalystChart.tsx` uses semantic chart tokens and rejects `null`/non-finite suppressed values instead of converting them to `0`, preserving the honest `"Chart unavailable or unsupported for ... (missing or privacy-restricted values)."` fallback.
- Financial definitions remain strictly separated: Demo Order Value, Simulated Captured, Simulated Refunded, Net Simulated Value, and Verified Real Paid Revenue (`₹0` while production Razorpay is disabled).
