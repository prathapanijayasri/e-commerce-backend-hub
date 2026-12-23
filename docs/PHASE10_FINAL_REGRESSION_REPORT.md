# Phase 10 Final Regression Report

## Order Tracking Timeline Fix (Phase 10.7)
- **Root cause (dual):**
  1. `backend/scripts/startIsolatedBrowserTest.js`: synthetic `SS-ISO-TEST-001` omitted a `confirmed` entry between `placed` and `preparing`.
  2. `src/components/orders/OrderTrackingTimeline.tsx`: completed stages (`idx < currentIdx`) without a recorded timestamp fell through to `"Pending"` instead of `"Completed — time unavailable"`.
- **Correction:**
  - Updated `OrderTrackingTimeline.tsx` to render `"Completed — time unavailable"` for completed stages without timestamps and migrated legacy `emerald`/`gold` classes to semantic tokens.
  - Updated `SS-ISO-TEST-001` fixture to include `confirmed` (`statusVersion: 3`).
  - Added 2 regression tests in `src/test/phase10_4TrackingPayments.test.tsx`.

## Verified Lighthouse Progression (User-Measured Local Production Preview)
| Metric | Before (3-run median) | After (3-run median) | Desktop (1 run) |
|---|---:|---:|---:|
| Performance | 89 | **96** | **96** |
| Accessibility | 100 | **100** | **100** |
| Best Practices | 96 | **96** | **96** |
| SEO | 100 | **100** | **100** |
| FCP | 1.5s | **0.9s** | **0.9s** |
| LCP | 3.7s | **2.7s** | **2.7s** |
| TBT | 60ms | **60ms** | **60ms** |
| CLS | 0.010 | **0.011** | **0.011** |
| Speed Index | 1.5s | **0.9s** | **0.9s** |
