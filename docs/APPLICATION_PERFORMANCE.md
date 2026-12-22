# Application Performance (`docs/APPLICATION_PERFORMANCE.md`)

## Measured Root Causes
1. **Intentional `bcrypt` cost on auth:** `register` (~164 ms) and `login` (~115 ms median) are dominated by `bcryptjs` cost factor 10 — preserved intentionally for password security.
2. **Mongoose document hydration on auth middleware:** `verifyToken` and auth lookups previously hydrated full Mongoose documents instead of plain `.lean()` objects.
3. **Duplicate storefront product fetch key:** `MenuSection.tsx` invoked `useProducts({ limit: 50, sort: "name_asc" })` and `useProducts({ search: undefined, category: undefined, limit: 50, sort: "name_asc" })` with unnormalized query keys.
4. **Eagerly bundled `ChatBot` widget:** The floating AI Barista widget was bundled directly in the main storefront entry chunk.
5. **Unbounded retry on `401`/`403`:** `useRecommendations` retried expired/denied requests blindly instead of failing fast.
6. **External hosting / Atlas RTT:** Local API medians are all under 5 ms (except `bcrypt` auth); real-world perceived lag on deployed environments comes from remote MongoDB Atlas RTT and free-tier cold starts (Render/Vercel).

## Optimizations Applied
- `backend/config/db.js`: Added explicit connection pool & timeout defaults (`maxPoolSize: 10`, `minPoolSize: 1`, `socketTimeoutMS: 45000`, `serverSelectionTimeoutMS: 10000`). Warm reuse measured at **0.03 ms**.
- `backend/middleware/auth.js` & `backend/routes/authRoutes.js`: Switched auth lookups to `.lean()`.
- `src/hooks/useProducts.ts`: Normalized query keys (stripping `undefined`, `""`, `"all"`) to deduplicate requests; set `staleTime: 60s`, `gcTime: 5 min`, `refetchOnWindowFocus: false`.
- `src/hooks/useRecommendations.ts`: Set `staleTime: 60s`, `gcTime: 5 min`, `refetchOnWindowFocus: false`, and skipped retries on `401`/`403`.
- `src/components/MenuCard.tsx`: Added `decoding="async"` alongside `loading="lazy"`.
- `src/App.tsx`: Lazy-loaded `<ChatBot />` inside `<Suspense fallback={null}>`.

## Local Benchmarks (`MongoMemoryReplSet`, Warm)
| Operation | Before Median / P95 | After Median / P95 | Payload |
| --- | --- | --- | --- |
| MongoDB cold / warm connect | 28.15 ms / 0.03 ms | 28.91 ms / 0.03 ms | — |
| `POST /api/auth/register` | 162.50 ms | 164.06 ms | — |
| `POST /api/auth/login` | 115.53 ms / 118.59 ms | 115.21 ms / 117.54 ms | 317 B |
| `GET /api/products?limit=50` | 3.06 ms / 9.48 ms | 3.14 ms / 13.32 ms | 7,750 B |
| `GET /api/recommendations?limit=4` | 4.32 ms / 20.02 ms | 4.42 ms / 19.94 ms | 3,104 B |
| `GET /api/cart` | 2.55 ms / 3.54 ms | 2.57 ms / 3.48 ms | 165 B |
| `GET /api/admin/me` | 2.12 ms / 2.61 ms | **1.96 ms / 2.48 ms** | 164 B |
| `GET /api/admin/dashboard?range=30d` | 4.03 ms / 7.75 ms | 4.11 ms / 7.89 ms | 453 B |

## Image Assets (Already Lightweight)
- Product images (`public/images/*.jpg`): 14 KB – 21 KB each (`loading="lazy" decoding="async"`).
- Hero image (`src/assets/hero-coffee.jpg`): 185 KB.

## Real MongoDB Atlas Read-Only Measurements (Verified)
Measured read-only against the configured `MongoDB Atlas (SRV)` cluster (zero writes, zero credentials printed):
- **Cold connection:** `3,011.69 ms` (3.01 s)
- **Warm cached connection reuse:** `0.04 ms`
- **First ping after connect:** `1,985.13 ms`
- **Warm pings (5 samples):** `1985.13`, `262.86`, `296.31`, `362.05`, `308.29` ms (**median `308.29 ms`**)
- **`Product.find` (12 active coffee products, 3 samples):** `307.39`, `307.85`, `324.37` ms (**median `307.85 ms`**)

**Key finding:** Every single MongoDB Atlas round trip costs **~308 ms** purely in network RTT from this machine (vs. ~0.3 ms on local `MongoMemoryReplSet`). Therefore, **eliminating sequential DB/API round trips** has 100× more real-world impact than micro-optimizing JS or local CPU time.

## Additional Real-Environment Fixes Applied
- `src/pages/Auth.tsx`: Changed `await syncCartAfterLogin()` to non-blocking `void syncCartAfterLogin()` so login navigates immediately instead of stalling for 1–2 extra Atlas round trips (~308–616 ms saved on every login).
- `src/hooks/useProducts.ts`: Normalized query keys (`undefined`, `""`, `"all"`) to deduplicate equivalent catalog requests.

## Remaining Limitations
- Cross-region RTT to the Atlas cluster (~308 ms/ping) is a geographic/hosting factor that code alone cannot remove. Moving the backend (Render/Vercel) to the same cloud region as the MongoDB Atlas cluster is the single highest-impact infrastructure improvement available.
- Free-tier hosting cold starts and MongoDB Atlas cross-region network latency dominate production TTFB; local benchmarks measure application CPU + in-memory DB time only.
- `bcryptjs` runs in JS on the Node event loop; cost factor 10 is intentionally preserved for security.
