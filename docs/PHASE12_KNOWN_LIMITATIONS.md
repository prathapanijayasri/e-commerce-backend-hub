# Phase 12 Known Limitations

1. `3` frontend production advisories (`react-router`, `react-router-dom`, `zod`) require breaking major upgrades (`react-router-dom@7`, `zod@4`).
2. `9` additional frontend dev/test advisories (`vite`, `esbuild`, `vitest`, `@vitest/mocker`, `tinypool`, `jsdom`, `parse5`, `@tailwindcss/typography`, `postcss-selector-parser`) require major upgrades or downgrades and are **not** shipped in production `dist/`.
3. `2` backend dev-only moderate advisories (`nodemon`, `minimatch`) are local watcher only; backend production audit is **`0` vulnerabilities**.
4. Actual Razorpay activation and persistent production WebSocket hosting remain deferred.
5. **`vite.config.ts` hardened to `host: "127.0.0.1"`** (loopback-only). This reduces network exposure on untrusted Wi-Fi/LANs but does **not** resolve the underlying `vite` advisories (major `vite@8` deferred). Static production `dist/` is unaffected.
6. Production deployment approval remains pending. Previously deferred AI/payment/privacy edge cases are not marked passed without direct evidence.
