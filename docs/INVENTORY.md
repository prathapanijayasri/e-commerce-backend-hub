# Inventory & Order Transaction Guide (`docs/INVENTORY.md`)

## Dual Inventory Pools

To prevent demo orders from corrupting real merchant stock, every `Product` tracks two integer pools:

| Pool | Field | Used By |
| :--- | :--- | :--- |
| **Merchant Pool** | `product.stock` | Real paid orders (future payment gateway phase) & admin restocks |
| **Demo Pool** | `product.demoStock` | Current `demo_unpaid` checkout testing |

> **Important:** Adding an item to the cart does **not** reserve stock. Stock is validated on cart updates and revalidated atomically during checkout.

---

## Preventing Overselling (Atomic Updates + Transactions)

Inside `POST /api/orders`, Sip & Soothe wraps order creation, stock deduction, and cart clearing in a **single MongoDB transaction** (`session.withTransaction`):

1. Creates the `Order` document (`paymentStatus: "demo_unpaid"`, `inventoryPool: "demo"`).
2. For each ordered item, runs a **conditional atomic update**:
   ```js
   Product.findOneAndUpdate(
     { productCode, status: "active", isAvailable: true, [poolField]: { $gte: quantity } },
     { $inc: { [poolField]: -quantity } },
     { session }
   );
   ```
   - Because the `>= quantity` condition is checked atomically by MongoDB, two concurrent customers buying the last drink can **never** both succeed and push stock negative.
3. Writes an `InventoryMovement` audit record for every deduction inside the same transaction.
4. Removes purchased items from the user's persistent `Cart` inside the same transaction.
5. If **any** step fails (insufficient stock, unavailable product, validation error), MongoDB **rolls back the entire transaction** — no partial order, no lost stock, cart preserved!

### Replica Set Requirement
MongoDB transactions require a **replica set** deployment:
- **MongoDB Atlas:** Uses replica sets by default.
- **Automated Tests:** Uses `MongoMemoryReplSet` (in-memory replica set) in `backend/tests/`.

---

## Checkout Idempotency & Price-Change Detection

- **Idempotency:** Send an `Idempotency-Key` header (or `idempotencyKey` body field). Retrying the same checkout returns the existing order (`200 OK`, `idempotentReplay: true`) without deducting stock twice.
- **Price-change protection:** Send `expectedTotalInMinorUnits` from the checkout screen. If an admin changed a price since checkout loaded, the server returns `409 PRICE_CHANGED` with the new authoritative total so the customer must reconfirm.

---

## Admin Stock Adjustment API

```http
PATCH /api/products/:identifier/stock
Authorization: Bearer <admin-jwt>
Content-Type: application/json

{ "delta": 25, "inventoryPool": "merchant", "reason": "admin_restock" }
```
- Requires `verifyToken` + `requireAdmin`.
- Rejects non-integer, zero, or negative-resulting stock adjustments.
- Automatically records an `InventoryMovement` audit document.
