# Preference & Recommendation API (`docs/PREFERENCE_API.md`)

## Preferences Endpoints (Require `Authorization: Bearer <jwt>`)
All responses return `Cache-Control: private, no-store`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/preferences` | Returns user's saved preferences or safe defaults (`hasSavedPreferences: false`) |
| `PUT` | `/api/preferences` | Validates & saves preferences (`minBudget <= maxBudget`, canonical product codes) |
| `DELETE` | `/api/preferences` | Resets preferences only (never deletes account or historical orders) |

## Recommendations Endpoint (`optionalAuth`)
- `GET /api/recommendations`
- Supported query parameters: `category`, `budget`, `budgetExclusive` (`true`/`false`), `temperature` (`hot`/`cold`), `useHistory` (`true`/`false`), `excludeUsual` (`true`/`false`), `limit` (`1–12`).
- **Invalid JWT:** returns `401 Unauthorized` (never downgraded to guest).
- **Caching:** `Cache-Control: private, no-store` for both guest and personalized responses (prevents shared-proxy leakage).
