# Admin Dashboard (`docs/ADMIN_DASHBOARD.md`)

## Overview
Phase 6 introduces a lazy-loaded, espresso/gold-themed Administrator Portal under `/admin/*` covering Overview, Products, Orders, Inventory, Customers, Analytics, Audit Logs, and Settings.

## Routes
- `/admin` — Business Overview Dashboard
- `/admin/products` — Product CRUD & soft archival
- `/admin/orders` — Order fulfillment state machine
- `/admin/inventory` — Merchant vs. demo stock adjustments & movements
- `/admin/customers` — Privacy-conscious customer directory
- `/admin/analytics` — MongoDB aggregation charts (Recharts)
- `/admin/audit-logs` — Append-only administrative activity log
- `/admin/settings` — Admin session summary & logout

## Administrator Setup
Reuse the existing `backend/scripts/promoteAdmin.js` maintenance script. No default admin credentials or public admin registration endpoints exist.

## Stability & Verification
- Inner `<Suspense>` + `<AdminErrorBoundary>` around `<Outlet />` keeps the sidebar and header mounted across route changes.
- Pre-Phase-2 legacy orders remain visible with honest `Legacy (unverified)` / `Legacy` badges and are protected from unsafe status changes or restocking.
- Manual browser verification: **12 / 12 checks completed by user**.
