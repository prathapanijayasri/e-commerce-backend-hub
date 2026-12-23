# Lighthouse-Guided Performance Optimization (Phase 10.6.2)

## Measured Baseline (3 Mobile Lighthouse Runs on `http://localhost:4173`)
| Metric | Run 1 | Run 2 | Run 3 | Median |
|---|---:|---:|---:|---:|
| Performance | 88 | 90 | 89 | **89** |
| Accessibility | 100 | 100 | 100 | **100** |
| Best Practices | 96 | 96 | 96 | **96** |
| SEO | 100 | 100 | 100 | **100** |
| FCP | 1.7s | 1.5s | 1.5s | **1.5s** |
| LCP | 3.7s | 3.6s | 3.8s | **3.7s** |
| TBT | 70ms | 60ms | 60ms | **60ms** |
| CLS | 0.010 | 0.011 | 0 | **0.010** |
| Speed Index | 1.7s | 1.5s | 1.5s | **1.5s** |

### Note on 320ms Breakdown vs 3.7s Simulated LCP
Lighthouse's observed LCP breakdown (TTFB `10ms` + load delay `230ms` + load duration `10ms` + render delay `70ms` = `320ms`) reflects the fast unthrottled local loopback load, whereas the **3.7s** LCP score comes from Lighthouse's **simulated mobile 4G CPU/network throttling** (Lantern model), where downloading the `189.74 kB` hero JPEG and waiting on render-blocking Google Fonts (`169 KiB`) heavily penalizes simulated LCP.

## Implemented Optimizations
1. **Responsive WebP Hero Image (`src/components/HeroSection.tsx`):**
   - Generated 3 WebP variants via `/opt/homebrew/bin/cwebp` with visually lossless PSNR (`40.88–44.29 dB`):
     - `hero-coffee-768.webp`: `33,102 bytes` (**`32K`**, **`-82.6%`** vs `185K` JPEG)
     - `hero-coffee-1280.webp`: `68,202 bytes` (**`67K`**, **`-64.1%`**)
     - `hero-coffee-1920.webp`: `140,080 bytes` (**`137K`**, **`-26.2%`**)
   - Wrapped `<img>` in `<picture>` with `<source type="image/webp" srcSet="..." sizes="100vw" />` and kept original `hero-coffee.jpg` as fallback.
   - Set `loading="eager"`, `decoding="sync"` (removes async decode render delay on LCP), `fetchPriority="high"`, and intrinsic `width={1920}` / `height={1080}`.
2. **Non-Blocking Trimmed Google Fonts (`index.html`):**
   - Audited actual Tailwind font-weight usage across `src/`: `font-semibold` (122), `font-medium` (122), `font-normal` (3), `font-bold` (1), **`font-light` (0)**.
   - Dropped unused `Inter:300` and `Playfair Display:400` → `Playfair+Display:wght@600;700&family=Inter:wght@400;500;600;700&display=swap`.
   - Loaded stylesheet asynchronously via `media="print" onload="this.media='all'"` with `<noscript>` fallback to eliminate render-blocking external CSS on initial paint.
3. **JS & CSS Preservation (Evidence-Backed):**
   - All heavy dependencies (`Recharts`, `Socket.IO`, `AdminLayout`, 10 admin pages, `ChatBot`, `Auth`, `Checkout`, `MyOrders`, `Preferences`, `OrderTracking`, `PaymentStatus`, `ProductDetailsDialog`) remain strictly lazy-loaded.
   - Avoided aggressive CSS purging that could break dynamic Tailwind classes or admin routes.
