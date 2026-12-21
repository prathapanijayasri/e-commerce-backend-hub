# Recommendation Engine (`docs/RECOMMENDATION_ENGINE.md`)

## Two-Stage Pipeline

### Stage 1: Hard Filtering
1. Canonical `productCode` exists and is non-empty (excludes legacy `iPhone 15`).
2. `status === "active"`, `isAvailable === true`, `demoStock > 0`.
3. Current explicit request constraints always override saved preferences (`category`, `temperature`, `caffeine`, `dietary`, `budget`).
4. **Strict budget semantics:**
   - `"under 300"` (`budgetExclusive: true`) → `priceInMinorUnits < 30000` (excludes ₹300 Americano).
   - `"up to 300"` (`budgetExclusive: false`) → `priceInMinorUnits <= 30000` (includes ₹300 Americano).

### Stage 2: Deterministic Weighted Ranking
Configurable default weights (`backend/services/recommendationService.js`):

| Signal | Weight | Condition |
| :--- | :---: | :--- |
| `explicitPreference` | `0.40` | Saved preferences, mood, or flavor present |
| `orderHistoryAffinity` | `0.25` | `orderHistoryConsent === true` and `useHistory !== false` |
| `favoriteBoost` | `0.15` | Customer has saved favorite products |
| `budgetAffinity` | `0.10` | Request or saved budget set |
| `timeOfDay` | `0.05` | Gentle morning/afternoon/evening temperature tie-breaker |
| `diversity` | `0.05` | Caps at 2 per category when more candidates exist |

Weights are automatically **normalized** over active signals. Ties break deterministically by `(score DESC, priceInMinorUnits ASC, productCode ASC)`.

## Cold-Start Strategy
Guests, new customers, and opted-out users receive active, available coffee products with category diversity and verified menu-based explanations — zero fabricated bestseller statistics or confidence scores.
