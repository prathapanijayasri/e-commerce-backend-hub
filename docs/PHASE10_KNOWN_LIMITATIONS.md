# Phase 10 Known Limitations & Deferred Work

1. Actual Razorpay account activation, KYC/PAN, and live Test Mode provider integration remain **deferred**.
2. Production Razorpay payments remain **disabled**.
3. Simulated payment tests are not equivalent to actual provider gateway/webhook verification.
4. Persistent production WebSocket hosting remains **deferred**.
5. Mobile median LCP is **`2.7s`** (slightly above the `2.5s` engineering target).
6. Google Fonts transfer size remains essentially unchanged.
7. Lighthouse Best Practices score remains **`96`**.
8. Local Lighthouse measurements are lab measurements, not production field Core Web Vitals.
9. Full independent WCAG 2.2 AA certification has not been conducted.
10. The `8` existing `react-refresh/only-export-components` ESLint warnings remain.
11. Previously deferred concurrency, account-switch, and custom/partial-period privacy regression cases remain scheduled for later hardening phases.
12. Phase 11 (standalone optimization), Phase 12 (CI/CD & broader testing), Phase 13 (deployment), and Phase 14 (final documentation/resume) have **not started**.
