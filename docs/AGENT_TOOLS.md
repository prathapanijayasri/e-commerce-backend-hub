# Agent Tool Registry & Permissions (`docs/AGENT_TOOLS.md`)

## Permission Matrix

| Tool | Guest | Customer | Mutation? | Purpose |
| :--- | :---: | :---: | :---: | :--- |
| `searchMenu` | Allowed | Allowed | No | Filter active MongoDB coffee catalog (`maxPrice`, `category`, `query`, `temperature`) |
| `getProductDetails` | Allowed | Allowed | No | Verified price, ingredients, allergens (`unknown` if unverified), availability |
| `checkStock` | Allowed | Allowed | No | Read-only demo stock check for requested quantity (no reservation) |
| `recommendDrink` | Allowed | Allowed | No | Deterministic filtering & ranking by mood, budget, temperature, caffeine, flavor |
| `getCart` | Blocked (`LOGIN_REQUIRED`) | Allowed | No | Authenticated customer's live cart from MongoDB |
| `addToCart` | Blocked | Allowed* | **Yes** | Add 1–20 units via `cartService` (intent-gated + idempotent) |
| `updateCart` | Blocked | Allowed* | **Yes** | Set exact quantity 1–20 via `cartService` |
| `removeFromCart` | Blocked | Allowed* | **Yes** | Remove one item via `cartService` (no clear-all tool exposed) |
| `getOrderHistory` | Blocked | Allowed | No | Paginated list of own orders (minimal fields, no email/PII) |
| `getOrderStatus` | Blocked | Allowed | No | Status of one order owned by authenticated customer |
| `prepareCheckout` | Blocked | Allowed | No | Revalidates cart & totals in paise; **NEVER places orders or deducts stock** |

*\*Cart mutations require explicit customer intent in the current message; advisory questions (e.g., `"Would you recommend two espressos?"`) trigger a single-use server-side `AgentConfirmation` button instead.*

---

## Explicitly Excluded Tools
No admin tools, inventory adjustment tools, arbitrary MongoDB queries, shell execution, HTTP fetch tools, or payment/order-creation tools are exposed to Gemini.
