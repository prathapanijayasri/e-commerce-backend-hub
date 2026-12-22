# Real-Time Security (`docs/REALTIME_SECURITY.md`)

- **Handshake auth:** JWT sent exclusively in `handshake.auth.token` (URL query tokens rejected with `QUERY_TOKEN_FORBIDDEN`).
- **DB-backed verification:** Socket auth and periodic session revalidation verify user existence and current role in MongoDB; expired/deleted accounts receive `auth:expired` and are disconnected.
- **Private rooms:** Server derives room name `order:<orderId>` only after verifying ownership in MongoDB (or `admin` role). Non-owners and invalid IDs receive `ORDER_NOT_FOUND` / `INVALID_ORDER_ID`.
- **Post-commit emission:** `order:status_updated` is emitted **strictly after** the MongoDB transaction commits. Failed transitions emit nothing.
- **Rate limits & payload caps:** Per-socket subscription rate limiting (`REALTIME_MAX_SUBS_PER_MIN`, default `30`), `maxHttpBufferSize: 16KB`, and explicit CORS origin allowlist.
- **Cache safety:** Logout disconnects the shared socket and cancels/removes `["order-tracking"]` React Query caches.
