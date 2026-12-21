# Personalization Privacy & Security (`docs/PERSONALIZATION_PRIVACY.md`)

## Privacy Guarantees
- **Opt-in consent defaults:** `orderHistoryConsent` and `behavioralConsent` default to `false`.
- **No fabricated profiles:** Unsaved users receive safe defaults (`hasSavedPreferences: false`).
- **Demo vs. paid separation:** `customerInsightsService.js` counts `paidOrderCount` and `demoOrderCount` separately — demo spending is never treated as real revenue.
- **No sensitive inferences:** Never infers health conditions, religion, or protected attributes. Does not collect location, audio recordings, or device fingerprints.
- **Minimal LLM context:** Full order histories and user profiles are never sent to Gemini.
- **Allergen honesty:** Unknown allergens remain `"unknown"` and are never claimed as safe.
- **Request-wide history opt-out:** When a customer opts out of history in a message (e.g., *"don't use my previous orders"*), `toolExecutor.js` both forces `recommendDrink({ useHistory: false })` AND blocks `getOrderHistory` / `getOrderStatus` (`HISTORY_OPTED_OUT`) for that turn.

## Security Guarantees
- Ownership strictly enforced from verified JWT (`req.user.id`).
- Personalized HTTP responses set `Cache-Control: private, no-store`.
- React Query caches are scoped by a non-secret account identifier (`user:<userId>` or `"guest"`, never JWT fragments); logout cancels in-flight queries and clears private recommendation and preference caches.
- Resetting preferences (`DELETE /api/preferences`) leaves `User` and `Order` documents untouched.
- Recommendations never mutate carts, inventory, or orders automatically.

## Known Limitations
- Behavioral click/view event tracking is opt-in schema-ready (`behavioralConsent`) but event collection is intentionally not enabled in this phase.
- Popularity ranking is deferred until sufficient verified paid order volume exists.
