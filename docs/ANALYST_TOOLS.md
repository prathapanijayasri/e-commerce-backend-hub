# Business Analyst Tool Registry (12 Read-Only Tools)

1. `getBusinessOverview` — total/active/completed/cancelled/legacy orders, demo value, verified revenue, inventory counts
2. `getOrderTrends` — daily, weekly, or monthly chronological buckets (zero-filled)
3. `getTopProducts` — ranked by quantity, order_count, completed_quantity, or demo_value (historical snapshots, limit ≤ 20)
4. `getCategoryPerformance` — order counts, quantities, demo value, share % (`Unknown` fallback)
5. `getInventoryInsights` — advisory `demoStock` vs actual `stock` separation, default threshold 10 if unconfigured
6. `getPeakOrderingHours` — hour-of-day, day-of-week, weekday vs weekend in `Asia/Kolkata`
7. `getCustomerInsights` — strictly aggregated, zero PII, small-group suppression (`< 3`)
8. `getCustomerRetention` — new vs returning share (explicitly distinguished from cohort retention)
9. `getProductCombinations` — unordered canonical pairs counted once per basket (support, confidence, lift)
10. `compareBusinessPeriods` — equivalent-duration note, `null` % change on zero baseline
11. `getFulfillmentInsights` — actual `statusHistory` transition durations (avg & median minutes)
12. `getCancellationInsights` — explicit denominator, daily trend, product observations (no personal notes)

## Phase 8 Compatibility

- Existing 12 read-only AI Analyst tools remain read-only and exclude Razorpay Test Mode payments (`test_paid` and test refund statuses) from verified real paid revenue.
