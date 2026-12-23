# Performance Measurement Report (Phase 10.6)

## Methodology & Honest Limitations
- **Tooling Available:** Node.js `v22.16.0`, Vite `npm run build` static bundle analysis. Google Chrome & Safari are installed on macOS; `lighthouse` CLI is not installed globally and sandbox blocks network downloads.
## Actual Mobile Lighthouse Baseline (User-Measured on `http://localhost:4173`)
- Median across 3 runs: Performance **89**, Accessibility **100**, Best Practices **96**, SEO **100**, FCP **1.5s**, LCP **3.7s**, TBT **60ms**, CLS **0.010**, Speed Index **1.5s**.
- See `docs/LIGHTHOUSE_PERFORMANCE_OPTIMIZATION.md` for full breakdown, 320ms vs 3.7s simulated LCP explanation, and Phase 10.6.2 WebP hero & non-blocking font optimizations.
- **Static Production Bundle Graph:** Recorded directly from `npm run build` output in this session (main JS budget cap: `447.52 kB` raw / `137.71 kB` gzip).

## Verified Lazy-Loading Boundaries
- Storefront does **NOT** eagerly load: `AdminLayout`, admin pages, `Recharts` (`PieChart`), `Socket.IO`, `Auth`, `Checkout`, `MyOrders`, `Preferences`, `OrderTracking`, `PaymentStatus`, `ProductDetailsDialog`, or `ChatBot`.
- Entering `/admin/*` does **NOT** mount or fetch the customer `ChatBot` chunk (`CustomerChatBotGate`).
- `Recharts` is isolated strictly to lazy admin analytics/analyst routes (`Analytics`, `AiAnalyst`).
