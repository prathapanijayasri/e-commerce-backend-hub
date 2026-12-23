# Storefront Testing (Phase 10.1)

## Automated Coverage

- New suite: `src/test/phase10_1Storefront.test.tsx` (5 tests covering guest/authenticated Navbar, mobile menu Escape dismissal, Hero CTAs, MenuCard details dialog & out-of-stock guard, AiBaristaShowcase, truthful AboutSection, and Footer).
- All existing backend and frontend regression suites preserved.

## Isolated Manual Browser Preview

```bash
# Terminal 1 — Isolated backend (zero Atlas / Razorpay / Gemini)
node backend/scripts/startIsolatedBrowserTest.js

# Terminal 2 — Frontend on port 8081
npm run dev -- --port 8081
```

Open `http://localhost:8081` and inspect desktop & mobile viewports (`375px`, `768px`, `1024px`, `1440px`), category filters, sort dropdown, product details dialog, AI Barista trigger, and Footer navigation.
