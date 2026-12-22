# Real-Time Testing (`docs/REALTIME_TESTING.md`)

- **Backend (`backend/tests/phase7_realtime.test.js`):** Ephemeral local HTTP + Socket.IO server + `MongoMemoryReplSet` + real `socket.io-client`. Verifies missing/invalid/expired/query-string JWT rejection, private ownership isolation, `statusVersion` increment, stale `expectedStatusVersion` (`409 STATUS_CONFLICT`), IDOR `404`, legacy order `trackingAvailable: false`, malformed payload rejection, and zero emission on invalid transition.
- **Frontend (`src/test/phase7OrderTracking.test.tsx`):** Verifies tracking snapshot rendering, demo label, legacy order message, cancelled timeline state, and connection status badges.

## Final Verification Results
- **Backend (`npm --prefix backend test`):** **90 / 90 passed** (20 suites)
- **Frontend (`npm test`):** **46 / 46 passed** (10 files)
- **Total automated tests:** **136 / 136 passed**
- **ESLint:** 0 errors, 8 benign `react-refresh/only-export-components` warnings
- **TypeScript (`npx tsc -p tsconfig.app.json --noEmit`):** 0 errors
- **Production build:** Passed (`OrderTracking` lazy chunk `14.35 kB`, lazy `socket.io-client` `42.30 kB`, main storefront `416.38 kB`)
- **Manual two-window browser checks:** **10 / 10 passed** (confirmed by user using isolated test orders)

```bash
npm run lint
npx tsc -p tsconfig.app.json --noEmit
npm test
npm --prefix backend test
npm run build
```
