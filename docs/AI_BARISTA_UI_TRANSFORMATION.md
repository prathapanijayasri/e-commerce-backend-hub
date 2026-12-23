# AI Barista UI Transformation (Phase 10.3)

- Replaced hardcoded inline hex colors (`#1a1208`, `#6f4e37`, `#3d1f0a`) in `src/components/ChatBot.tsx` with Phase 10.0 semantic tokens (`bg-card`, `bg-espresso`, `border-border`, `bg-primary`, `text-warm-cream`).
- Added accessible Escape-key dismissal with focus restoration to the opener button, `aria-expanded`, mobile viewport-safe max height, and IME composition guard on `Enter`.
- Preserved all Phase 3/4/5/10.1.2 features: 11 customer tools, structured product cards, single-use confirmation actions, auth-token-change conversation reset, retry controls, and sanitized HTTP `503` error surfacing.
- Kept `ChatBot` lazy-loaded (`~10 kB` raw).
