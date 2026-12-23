# Phase 14.0 — AI Tool Registry Audit (`23` Total Tools)

The application implements **two strictly isolated Agentic AI systems** using `@google/genai` function calling — never a single unrestricted prompt or chatbot.

## 1. Customer AI Barista (`11` Tools — `backend/ai/toolRegistry.js`)
| # | Tool Name | Access | Behavior | Safeguards |
|---|---|---|---|---|
| 1 | `searchMenu` | Public | Read-only | Canonical active coffee products only (excludes archived/legacy) |
| 2 | `getProductDetails` | Public | Read-only | Truthful attributes; unknown allergens reported honestly |
| 3 | `checkStock` | Public | Read-only | Reads demo pool availability |
| 4 | `recommendDrink` | Public / Auth | Read-only | Respects opt-in consent & request-wide history opt-out |
| 5 | `getCart` | Auth | Read-only | Server-derived user scope (ignores model-supplied `userId`) |
| 6 | `addToCart` | Auth | **Mutation** | 3-state intent gate: voice always requires `AgentConfirmation`; text confirms on ambiguous/mismatch; direct imperative text executes transactionally with `AgentMutationReceipt` + stock/price check |
| 7 | `updateCart` | Auth | **Mutation** | Same 3-state intent gate (voice confirms; ambiguous/mismatched text confirms) + atomic idempotency |
| 8 | `removeFromCart` | Auth | **Mutation** | Same 3-state intent gate (voice confirms; ambiguous/mismatched text confirms) + atomic idempotency |
| 9 | `getOrderHistory` | Auth | Read-only | Blocked during history opt-out recommendations |
| 10 | `getOrderStatus` | Auth | Read-only | Ownership-verified; blocked during history opt-out |
| 11 | `prepareCheckout` | Auth | Read-only | Summarizes cart for checkout — **never places orders or pays** |

## 2. Admin AI Business Analyst (`12` Read-Only Tools — `backend/ai/businessAnalyst/analystToolRegistry.js`)
All 12 require **database-backed `admin` role verification**, strict Zod schema validation, bounded execution (`4` iterations / `6` tool calls / `25s` total), and zero mutation capabilities:
1. `getBusinessOverview`
2. `getOrderTrends`
3. `getTopProducts`
4. `getCategoryPerformance`
5. `getInventoryInsights`
6. `getPeakOrderingHours`
7. `getCustomerInsights` *(small-cohort `< 3` & complementary suppression)*
8. `getCustomerRetention` *(privacy-suppressed on restricted/overlapping ranges)*
9. `getProductCombinations`
10. `compareBusinessPeriods`
11. `getFulfillmentInsights`
12. `getCancellationInsights`

## Why This Is Agentic AI (Not a Simple Chatbot)
- Multi-step server-orchestrated tool selection & execution loop with Gemini model fallback (`gemini-3.5-flash-lite` → `gemini-3.5-flash` → `gemini-flash-latest`).
- Server-enforced authorization, Zod argument validation, single-use confirmation tokens (`AgentConfirmation`), atomic mutation receipts (`AgentMutationReceipt`), and grounded deterministic fallback summaries.
- **Explicit boundary:** AI cannot autonomously place orders, process payments, issue refunds, change prices, mutate inventory, or modify user roles.
