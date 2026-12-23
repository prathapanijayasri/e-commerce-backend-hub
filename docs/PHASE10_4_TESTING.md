# Phase 10.4 Testing

- **New frontend suite:** `src/test/phase10_4TrackingPayments.test.tsx` (3 tests: partial refund breakdown, pending verification without false success, and full simulated refund with `₹0` remaining).
- **Isolated tracking scenarios executed (`MongoMemoryReplSet`):**
  - T1 owner retrieval (`200`, `placed`, `₹250`)
  - T2 progression (`confirmed v2 → preparing v3 → ready_for_pickup v4 → completed v5`)
  - T3 cancellation (`200`, `cancelled`)
  - T4 invalid transition `completed → placed` (`409`)
  - T5 legacy order (`200`, `trackingAvailable: false`, `legacy_unverified`)
  - T6 ownership (guest `401`, other customer `404`)
- **Existing suites preserved:** `phase7OrderTracking.test.tsx`, `phase7_realtime.test.js`, `phase8Payments.test.tsx`, `phase8_1Lifecycle.test.tsx`, `phase8_payments.test.js`, `phase8_1_security_integrity.test.js` (covering T7–T8 and P1–P10).
- **Manual preview:** `node backend/scripts/startIsolatedBrowserTest.js` (or `--mock-payments`) + `npm run dev -- --port 8081`.
