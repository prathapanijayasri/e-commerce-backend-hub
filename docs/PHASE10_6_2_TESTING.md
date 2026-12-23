# Phase 10.6.2 Testing & Re-Measurement Guide

## Automated Regression Coverage
- Added hero LCP `<picture>` test in `src/test/phase10_6AccessibilityResponsive.test.tsx`:
  - Verifies `<source type="image/webp">` includes `768w`, `1280w`, `1920w` and `sizes="100vw"`.
  - Verifies fallback `<img>` has `loading="eager"`, `decoding="sync"`, `width="1920"`, `height="1080"`.

## Repeat 3 Mobile Lighthouse Runs (Manual Verification)
```bash
# Terminal 1: Isolated backend
node backend/scripts/startIsolatedBrowserTest.js

# Terminal 2: Production preview pointing at isolated backend
VITE_API_URL=http://127.0.0.1:5001 npm run build
npm run preview -- --port 4173
```
1. Open Chrome Incognito → `http://localhost:4173`.
2. Open DevTools → **Lighthouse** → Mode: Navigation, Device: **Mobile**, Categories: Performance, Accessibility, Best Practices, SEO.
3. Run 3 consecutive audits and compare the median against baseline (`Performance: 89`, `LCP: 3.7s`, `FCP: 1.5s`, `CLS: 0.010`, `TBT: 60ms`, `Accessibility: 100`).
4. Open DevTools → **Network** (filter `Img`) and confirm mobile loads `hero-coffee-768-*.webp` (~`32 KiB`) with **zero** duplicate `hero-coffee.jpg` download.
5. Verify Google Fonts stylesheet does not block initial paint and `Recharts` / `AdminLayout` chunks are NOT requested on `/`.
