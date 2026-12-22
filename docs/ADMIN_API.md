# Admin API Reference (`docs/ADMIN_API.md`)

All endpoints require `Authorization: Bearer <admin-jwt>` (`verifyToken` + `requireAdmin`) and return `Cache-Control: private, no-store`.

- `GET /api/admin/me` — Current admin summary & business timezone (`Asia/Kolkata`)
- `GET /api/admin/dashboard?range=today|7d|30d|custom` — KPI aggregations
- `GET /api/admin/products` — Paginated product list (`search`, `category`, `status`, `stockFilter`)
- `POST /api/admin/products` — Create canonical coffee product (`productCode` unique, `priceInMinorUnits`)
- `PATCH /api/admin/products/:id` — Update metadata (never renames `productCode`)
- `PATCH /api/admin/products/:id/archive` — Soft archive or restore (`{ archived, reason }`)
- `GET /api/admin/inventory` — Merchant & demo stock snapshot
- `GET /api/admin/inventory/movements` — Paginated movement history
- `POST /api/admin/inventory/adjustments` — Transactional, idempotent adjustment (`increase|decrease|set`)
- `GET /api/admin/orders` / `GET /api/admin/orders/:id` — Order list & detail (supports `orderType=demo|legacy|paid`, `status=legacy_unknown`; pre-Phase-2 legacy orders returned with `legacy_unverified` / `legacy_unknown` and `LEGACY-*` fallback reference)
- `PATCH /api/admin/orders/:id/status` — Explicit fulfillment transition (`placed -> confirmed -> preparing -> ready_for_pickup -> completed | cancelled`). Legacy orders missing status/paymentStatus return `409 LEGACY_ORDER_PROTECTED`.
- `GET /api/admin/customers` / `GET /api/admin/customers/:id` — Privacy-safe customer stats
- `GET /api/admin/analytics?range=today|7d|30d|custom` — Aggregation chart series
- `GET /api/admin/audit-logs` — Read-only, append-only audit history
