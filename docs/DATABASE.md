# Sip & Soothe — Database Architecture (`docs/DATABASE.md`)

Sip & Soothe uses **MongoDB Atlas** with **Mongoose** as its single authoritative runtime data store for users, products, shopping carts, orders, and inventory movements.

---

## Collections Overview

| Collection | Model File | Purpose |
| :--- | :--- | :--- |
| `users` | `backend/models/User.js` | Customer & admin accounts (`bcryptjs` password hashes, `role`) |
| `products` | `backend/models/Product.js` | Authoritative menu catalog, prices (paise), merchant & demo stock |
| `carts` | `backend/models/Cart.js` | One persistent shopping cart per authenticated user |
| `orders` | `backend/models/Order.js` | Immutable purchase-time snapshots, status history, idempotency keys |
| `inventorymovements` | `backend/models/InventoryMovement.js` | Audit log of every stock deduction, restock, or adjustment |

---

## Key Schema Design Decisions

1. **Integer minor currency units (paise):**
   - `priceInMinorUnits`, `unitPriceInMinorUnits`, `lineTotalInMinorUnits`, and `totalInMinorUnits` store integer paise (e.g., `₹250.00 = 25000`).
   - Eliminates JavaScript floating-point bugs (`0.1 + 0.2 !== 0.3`).
2. **No fabricated product attributes:**
   - Unverified `ingredients` and `dietary` default to `[]`; `allergens`, `temperature`, and `caffeineLevel` default to `"unknown"`.
3. **Separated merchant vs. demo inventory:**
   - `stock` = real merchant inventory (never touched by demo orders).
   - `demoStock` = isolated inventory pool deducted by `demo_unpaid` checkout testing.
4. **Immutable order snapshots:**
   - Every order stores `name`, `unitPriceInMinorUnits`, `price`, `lineTotalInMinorUnits`, and `lineTotal` at purchase time. Updating a product's price later never changes historical orders.
5. **Backward compatibility with legacy records:**
   - Sparse unique indexes on `Product.productCode`, `Order.orderNumber`, and `(Order.userId, Order.idempotencyKey)` ensure older documents lacking those fields continue to coexist without index errors.

---

## Indexes & Query Patterns

| Collection | Index | Type | Query Pattern Optimized |
| :--- | :--- | :--- | :--- |
| `users` | `{ email: 1 }` | Unique | Login / duplicate-email lookup |
| `products` | `{ productCode: 1 }` | Unique, sparse | `GET /api/products/:identifier`, cart/order lookup |
| `products` | `{ status: 1, category: 1, isAvailable: 1 }` | Compound | Public storefront filtering |
| `products` | `{ name: "text", description: "text", category: "text" }` | Text | Full-text search support |
| `carts` | `{ userId: 1 }` | Unique | One active cart per customer |
| `orders` | `{ userId: 1, createdAt: -1 }` | Compound | `GET /api/orders/my-orders` sorted newest-first |
| `orders` | `{ orderNumber: 1 }` | Unique, sparse | Order receipt lookup |
| `orders` | `{ userId: 1, idempotencyKey: 1 }` | Unique, sparse | Prevents duplicate orders on retry |
| `inventorymovements` | `{ productCode: 1, createdAt: -1 }` | Compound | Stock audit history per product |
| `inventorymovements` | `{ orderId: 1 }` | Single | Reconciliation by order |

---

## Connection Reuse

`backend/config/db.js` checks `mongoose.connection.readyState === 1` and caches the in-flight connection promise so neither Render nor Vercel opens a new connection per request.
