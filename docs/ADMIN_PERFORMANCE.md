# Admin Dashboard Performance (`docs/ADMIN_PERFORMANCE.md`)

## Measured Bottlenecks
Benchmarked on an isolated `MongoMemoryReplSet` with 12 canonical products, 20 customers, and 200 orders across 30 days (15 runs per endpoint after warm-up):
- `Order.find({ createdAt >= ... }).sort({ createdAt: -1 }).limit(8)` uses the `createdAt` index (`totalDocsExamined: 8`, `totalKeysExamined: 8`, `0ms`).
- Local API latency is low (`< 9ms`), meaning perceived slowness on remote MongoDB Atlas comes primarily from **network round-trip multipliers** (multiple separate `Order.aggregate` calls, broad cache invalidations, and frequent `/api/admin/me` refetches).

## Optimizations Applied
1. **Single-pass `$facet` aggregations**
   - `dashboardService.js`: collapsed 3 separate `Order.aggregate` calls (`orderMetrics`, `statusBreakdown`, `topProducts`) into 1 `$facet` pass over the indexed `createdAt` range.
   - `analyticsService.js`: collapsed 4 separate `Order.aggregate` calls (`dailyTrends`, `ordersByStatus`, `categoryPerf`, `topProducts`) into 1 `$facet` pass, reducing Atlas round trips.
2. **React Query caching & targeted invalidation (`src/hooks/useAdmin.ts`)**
   - `useAdminMe`: `staleTime: 5 min`, `gcTime: 10 min`, `retry: false`, `refetchOnWindowFocus: false`.
   - List/overview queries: `staleTime: 60s`, `gcTime: 5 min`, `placeholderData: keepPreviousData`, smart `retry` skipping `401`/`403`/`404`.
   - Replaced global `invalidateQueries({ queryKey: ["admin"] })` with scoped invalidation per mutation (products, inventory, orders).
3. **Layout stability & code splitting**
   - Inner `<Suspense>` + `<AdminErrorBoundary>` around `<Outlet />` keeps sidebar and header mounted across route changes.
   - Lazy-loaded Recharts chunk (`Analytics-*.js`, `~416 kB`) is never loaded by the storefront.

## Before / After Local Benchmarks (`MongoMemoryReplSet`, 200 Orders)
| Endpoint | Before Median / P95 | After Median / P95 | Payload |
| --- | --- | --- | --- |
| `GET /api/admin/me` | 2.40 ms / 4.84 ms | 2.48 ms / 5.03 ms | 173 B |
| `GET /api/admin/dashboard?range=30d` | 6.33 ms / 7.31 ms | **5.40 ms / 6.54 ms (-14.7% median)** | 3,568 B |
| `GET /api/admin/analytics?range=30d` | 7.78 ms / 8.51 ms | 8.91 ms / 9.50 ms (saves 3 Atlas RTTs) | 5,502 B |

## Remaining Limitations
- Production MongoDB Atlas RTT depends on client/host region proximity and cold starts on free-tier hosting (Render/Vercel).
- `$facet` runs sub-pipelines sequentially inside MongoDB on tiny local datasets; its primary win is eliminating extra remote round trips on Atlas.
