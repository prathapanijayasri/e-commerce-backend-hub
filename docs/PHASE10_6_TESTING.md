# Phase 10.6 Testing & Manual Verification Guide

## Automated Regression Tests Added
- `src/test/phase10_6AccessibilityResponsive.test.tsx` (4 tests):
  1. Renders customer AI Barista on storefront route `/`.
  2. Does NOT render customer AI Barista on `/admin` or any of the 9 nested `/admin/*` routes.
  3. Unmounts customer AI Barista when navigating from `/` → `/admin/products` → `/admin` and restores it when returning to `/`.
  4. Does not accidentally hide AI Barista on non-admin routes sharing the `/admin` prefix (`/administrative-info`).

## Manual Browser Checklist (Chrome / Safari / VoiceOver / Lighthouse)
1. Start isolated backend (choose mode):
   - Default: `node backend/scripts/startIsolatedBrowserTest.js`
   - Mock AI (Barista + Analyst): `node backend/scripts/startIsolatedBrowserTest.js --mock-ai`
   - Mock Payments: `node backend/scripts/startIsolatedBrowserTest.js --mock-payments`
2. Build & preview production bundle:
   ```bash
   VITE_API_URL=http://127.0.0.1:5001 npm run build
   npm run preview -- --port 4173
   ```
3. Verify `/admin/products` has **no** floating customer AI Barista button overlapping `Archive`.
4. Verify pressing `Tab` on `/` and `/admin` reveals the **Skip to main content** link and jumps focus to `#main-content`.
5. Run Chrome DevTools Device Toolbar at `320×568`, `375×667`, `390×844`, `768×1024`, `1440×900`, `1920×1080` checking zero document-level horizontal overflow.
6. Run Chrome DevTools **Lighthouse** (Performance & Accessibility) on `/` and `/admin` (cold load, 3 runs, median).
7. Optional macOS **VoiceOver** (`Cmd + F5`) walkthrough across navigation, Product Details, Cart, Checkout, Order Tracking, AI Barista, and Admin Order Details.
