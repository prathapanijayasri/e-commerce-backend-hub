# Responsive Design Audit (Phase 10.6)

## Scope & Confirmed Fixes
- **AI Barista Overlap on Admin Routes (Confirmed High Defect — Fixed):** Previously `ChatBot` was mounted unconditionally across all routes in `src/App.tsx`, obstructing admin table actions (e.g., `Archive` on `/admin/products`). Extracted `src/components/CustomerChatBotGate.tsx` so `ChatBot` only renders when `pathname !== "/admin" && !pathname.startsWith("/admin/")`.
- **Main Content Landmark & Skip Link:** Added focus-visible skip-to-main-content link in `src/App.tsx` targeting `#main-content` on both storefront (`src/pages/Index.tsx`) and admin (`src/layouts/AdminLayout.tsx`).
- **Existing Responsive Protections Preserved:**
  - `overflow-x-auto` table containers on all 6 admin data tables (`Products`, `Orders`, `Inventory`, `Customers`, `Payments`, `AuditLogs`) — no document-level `overflow-x-hidden` masking broken layouts.
  - Responsive Tailwind grids across storefront, commerce pages, order tracking, payment status, and admin dashboards.
  - `min-w-0` on flex/chart containers (`AdminLayout`, `Analytics`, `AnalystChart`) preventing Recharts overflow.
  - `Escape`-dismissible mobile drawers with focus restoration in `Navbar` and `AdminLayout`.

## Honest Viewport Verification Status
- Code-level responsive review & automated jsdom tests: **Completed**.
- Live browser screenshot/geometry capture across all 10 viewports (`320×568` → `1920×1080`): **Not tested in headless browser automation** (no Playwright/Puppeteer/Lighthouse CLI pre-installed). Manual verification checklist provided in `docs/PHASE10_6_TESTING.md`.
