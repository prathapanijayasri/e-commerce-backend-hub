# Real-Time Order Tracking (`docs/ORDER_TRACKING.md`)

Phase 7 adds secure, real-time coffee shop pickup tracking using Socket.IO with automatic authenticated REST polling fallback.

## Canonical Order Lifecycle
`placed` → `confirmed` → `preparing` → `ready_for_pickup` → `completed` (with explicit `cancelled` transitions).

- Demo orders remain labeled `Demo (unpaid)` (`demo_unpaid`).
- Pre-Phase-2 legacy orders display: *"Live tracking is unavailable for this historical order."*
- Tracking route: `/orders/:orderId/track` (linked from `/my-orders`).
- Lazy-loaded `socket.io-client` (`42.30 kB` chunk) is only downloaded when opening an active tracking page.
- Accurate error states distinguish loading (`Loading order tracking...`), network failures (**Retry**), `401` session expiry (**Log In**), `403`/`404` (`This order is unavailable.`), and `500+` errors.
