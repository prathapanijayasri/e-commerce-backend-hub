# Cart API & Persistence Guide (`docs/CART_API.md`)

## Architecture

- **Guest users (logged out):** Cart persists in `localStorage` (`sip_and_soothe_guest_cart`). Corrupted JSON is safely discarded on hydration. Stores only product ID, name, image, description, price, and quantity (no PII/secrets).
- **Authenticated users (logged in):** One active cart per user in MongoDB (`carts` collection, unique `userId` index).
- **On login:** Guest cart items are merged via `POST /api/cart/merge` using a client-generated `mergeKey` so retries never duplicate quantities.
- **On logout:** Frontend calls `resetCartOnLogout()` to prevent cart leakage between accounts on shared devices.
- **Authoritative prices:** MongoDB carts store **only** `productCode` and `quantity`. Prices and availability are always hydrated live from the `products` collection.

---

## Endpoints (All Require `Authorization: Bearer <jwt>`)

| Method | Endpoint | Body | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/cart` | — | Returns hydrated cart with live prices, availability, and totals |
| `POST` | `/api/cart/items` | `{ id, quantity }` | Adds/increments item (checks `1–20` cap & stock) |
| `POST` | `/api/cart/merge` | `{ items: [{ id, quantity }], mergeKey }` | Idempotently merges guest cart into user cart |
| `PATCH` | `/api/cart/items/:identifier` | `{ quantity }` | Sets exact quantity (`1–20`, checks stock) |
| `DELETE` | `/api/cart/items/:identifier` | — | Removes one item from cart |
| `DELETE` | `/api/cart` | — | Clears all items in the authenticated user's cart |

---

## Product API Summary

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | Public | Supports `search`, `category`, `minPrice`, `maxPrice`, `available`, `sort`, `page`, `limit` |
| `GET` | `/api/products/:identifier` | Public | Lookup by `productCode` (with legacy aliases) or Mongo `_id` |
| `POST` | `/api/products` | Admin JWT | Create product with validated allow-listed fields |
| `PATCH` | `/api/products/:identifier` | Admin JWT | Update metadata or archive (`status: "archived"`) |
| `PATCH` | `/api/products/:identifier/stock` | Admin JWT | Atomic stock adjustment + `InventoryMovement` log |

> **Known Limitations:** `localStorage` JWT storage carries XSS trade-offs (planned for a future cookie migration), and in-memory rate limiting is per-instance (not distributed across serverless nodes).
