# Real-Time API & Event Contracts (`docs/REALTIME_API.md`)

## REST Endpoints (Authenticated, `Cache-Control: private, no-store`)
- `GET /api/orders/:orderId/tracking` — Minimal customer-safe tracking snapshot (`orderId`, `orderNumber`, `status`, `statusVersion`, `paymentStatus`, `trackingAvailable`, `statusHistory`, `items`, `total`).
- `GET /api/orders/:orderId` — Same customer-safe snapshot.
- `PATCH /api/admin/orders/:id/status` — Admin-only; accepts optional `expectedStatusVersion` (`409 STATUS_CONFLICT` if stale).

## Socket.IO Events
- **Client → Server:** `order:subscribe` `{ orderId }` (ack `{ ok, code?, snapshot? }`), `order:unsubscribe` `{ orderId }`.
- **Server → Client:** `order:tracking_snapshot`, `order:status_updated` (`eventId`, `eventType`, `orderId`, `orderNumber`, `previousStatus`, `status`, `statusVersion`, `occurredAt`), `auth:expired`.
