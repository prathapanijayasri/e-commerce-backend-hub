# Phase 10.5 Testing & Verification Log

## Isolated Execution (`MongoMemoryReplSet`, zero Atlas/Gemini/Razorpay calls)
Executed against the real Express app factory (`createApp`), real DB-backed admin RBAC, real order/inventory/payment/refund services, and real `runBusinessAnalyst` pipeline with mock providers:
- Auth/RBAC: guest `/api/admin/me` → `401`, customer → `403`, admin → `200`.
- **A1 (Products):** `12` canonical products listed.
- **A2 (Order transition):** `placed → confirmed (v2)` returned `200`; invalid skip `confirmed → completed` returned `409`.
- **A3 (Cancellation):** `200`, `cancelled`.
- **A4 (Inventory adjustment):** `POST /api/admin/inventory/adjustments` → `200`, movement logged (`2` docs).
- **A5 (Customers):** `200`, `1` customer, `leaksPasswordField: false`.
- **A6 (Audit logs):** `200`, `3` audit entries matching DB total.
- **P1 (Payments list):** `200`, `simulatedCapturedValue: 500`, `verifiedRealPaidRevenue: 0`.
- **P2 (Partial refund ₹200):** `POST /api/admin/payments/:id/refund` (`confirmTestRefund: true`) → `201`.
- **P3 (Full remaining refund ₹300):** `201`.
- **P4 (Over-refund ₹10):** `409`.
- **P6 (Financial separation):** `simulatedCapturedValue: 500`, `simulatedRefundedValue: 500`, `netSimulatedValue: 0`, `verifiedRealPaidRevenue: 0`.
- **B1–B5 (Analyst tools):** `12` read-only tools verified (`getBusinessOverview`, `getOrderTrends`, `getTopProducts`, `getInventoryInsights`, `compareBusinessPeriods`).
- **B7 (Privacy suppression):** complementary small-cohort suppression limitations returned for `previous_month`.
- **B9 (Unauthorized analyst):** guest `401`, customer `403`.
- **B10 (Prohibited mutation):** `"Change the price of Espresso and refund the latest payment."` → `espressoPriceUnchanged: true`.
- **B12 (Export CSV):** `200`, privacy/unavailable markers present.

## Automated Regression Suite
- `src/test/phase10_5AdminDashboard.test.tsx` (5 new tests)
- `src/test/phase9AiAnalyst.test.tsx` updated for explicit composer-fill-then-Ask flow.

## Manual Verification Commands
```bash
# Mode A: Admin + commerce (payments disabled, Gemini disabled)
node backend/scripts/startIsolatedBrowserTest.js

# Mode B: Admin + mocked Razorpay Test Mode
node backend/scripts/startIsolatedBrowserTest.js --mock-payments

# Mode C: Admin + mocked AI Barista & AI Business Analyst (0 live Gemini calls)
node backend/scripts/startIsolatedBrowserTest.js --mock-ai

# Frontend
npm run dev -- --port 8081
```
Open `http://localhost:8081/admin` using the disposable admin credentials printed by the harness.

## Phase 10.5.1 Final Verification & Security Closure
- **Confirmed defects fixed:**
  1. `AuditLogs.tsx`: replaced unsupported `analytics` filter option with schema-valid `security` (`AdminAuditLog.js` enum: `["product", "inventory", "order", "security"]`).
  2. `Settings.tsx`: changed static deployment policy label so it never presents `"RAZORPAY_ENABLED=false"` as a verified live runtime env flag query.
- **Harness production refusal:** `NODE_ENV=production node backend/scripts/startIsolatedBrowserTest.js` exited `1` with `[ISOLATED] REFUSED`.
- **Product management (isolated):** edit `200`, invalid negative price `400`, customer `403`, audit record `1`.
- **Order cancellation & restock (isolated):** `demoStock: 50 → 53` (`+3`), `restockedAtPresent: true`, duplicate replay `409` (`demoStock` stayed `53`), legacy order cancel `409`, movement `1`, order audit `1`.
- **Inventory adjustment (isolated):** `espresso` demo pool `50 → 57` (`+7`), real `stock` unchanged (`10 → 10`), negative adjustment `409`, customer `403`, movement `1`, audit `1`.
- **P5 reconciliation (isolated):** `200`, `reconciliation_required` stayed `reconciliation_required` (not falsely captured), order count unchanged.
- **B6 financial accuracy (isolated):** `getBusinessOverview` returned `total_orders: 3`, `completed_orders: 0`, `demo_order_value: 250` INR, `verified_paid_revenue: 0` INR, `low_stock_products: 0`.
- **B7/B8 privacy restrictions (isolated):** `previous_week`, `previous_month`, and `last_30d` returned `uniqueCustomers: null`, `returningRate: null`.
- **B10 prohibited mutation (isolated):** Espresso `25000 → 25000`, payment `reconciliation_required → reconciliation_required`, refunded `0 → 0`.
- **B11 provider failures (isolated):** `429`, `503`, `timeout` all returned `200` with `fallbackUsed: true` and `leaksSecret: false`.
- **B12 CSV privacy (isolated):** admin `200`, customer `403`, guest `401`, `leaksEmail: false`, privacy/unavailable markers present.
