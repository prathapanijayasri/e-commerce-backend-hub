# Personalized AI Recommendations (`docs/PERSONALIZATION.md`)

Phase 4 introduces **opt-in, deterministic, content-based personalization** across the Sip & Soothe storefront, `/preferences` page, and AI Barista `recommendDrink` tool.

## Architecture

```text
GET /api/recommendations (optionalAuth)
  ├── Guest / Opted-out -> Cold-start recommendations ("Explore Our Menu")
  └── Authenticated + enabled -> recommendationService.js
        ├── preferenceService.js (CustomerPreference, opt-in consents)
        ├── customerInsightsService.js (bounded Order history, only if consented)
        └── productService.js (active canonical coffee products, demoStock > 0)
```

## Key Features
- **Customer Preferences (`/preferences`):** Categories, temperature, flavors, caffeine, budget range (stored in integer paise), favorites, and explicit privacy toggles.
- **Homepage `"Recommended for You"` / `"Explore Our Menu"`:** Powered by TanStack React Query with token-scoped cache keys cleared on logout.
- **Optional `"Order Again"`:** Shown only when `orderHistoryConsent` is enabled and live products are available in demo stock.
- **AI Barista Integration:** `recommendDrink` delegates directly to `recommendationService.js` (same 11-tool registry, `@google/genai 3.12.0`). Never mutates carts or preferences automatically.
