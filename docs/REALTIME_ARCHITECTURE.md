# Real-Time Architecture (`docs/REALTIME_ARCHITECTURE.md`)

```mermaid
sequenceDiagram
  participant Admin as Admin Portal
  participant API as Express REST API
  participant DB as MongoDB Atlas
  participant IO as Socket.IO Server
  participant Cust as Customer Browser

  Cust->>IO: connect (auth.token JWT)
  Cust->>IO: order:subscribe { orderId }
  IO->>DB: verify ownership
  IO-->>Cust: ack { ok: true, snapshot }
  Admin->>API: PATCH /api/admin/orders/:id/status
  API->>DB: transaction (status, statusVersion++, history, audit)
  DB-->>API: commit
  API->>IO: emitOrderStatusUpdated (post-commit)
  IO-->>Cust: order:status_updated (room order:<id>)
```

## Components
- `backend/realtime/` — `socketServer.js`, `socketAuth.js`, `orderSubscriptions.js`, `orderEvents.js`, `realtimeConfig.js`
- `backend/services/orderTrackingService.js` — Authoritative minimal customer-safe snapshot builder
- `src/realtime/` — `socketClient.ts`, `realtimeConfig.ts`, `realtimeTypes.ts`
- `src/hooks/useOrderTracking.ts` — Shared socket subscription + monotonic `statusVersion` reconciliation + REST polling fallback
- `src/pages/OrderTracking.tsx` — Dedicated customer tracking view
