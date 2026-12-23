# Customer Commerce Testing (Phase 10.2)

## Automated Coverage

- New suites:
  - `src/test/phase10_2CustomerCommerce.test.tsx` (3 tests: Auth accessible labels/password toggle/error state, CartSection empty & populated controls, MyOrders demo/test/legacy payment classification & Payment Status link).
  - `src/test/phase10_2_1Completion.test.tsx` (2 tests: Preferences opt-in default/save/reset, ChatBot sanitized HTTP 503 unavailability message).
- All existing backend and frontend regression suites preserved.

## Isolated Manual Browser Verification

```bash
# Terminal 1 — Isolated backend
node backend/scripts/startIsolatedBrowserTest.js

# Terminal 2 — Frontend on port 8081
npm run dev -- --port 8081
```

Walk through: Homepage → Menu → Add to Cart → `/auth` (Login/Register + password toggle) → Cart (`#cart`) → `/checkout` (Demo Checkout) → `/my-orders` (demo/test/legacy badges) → **Track Order**.
