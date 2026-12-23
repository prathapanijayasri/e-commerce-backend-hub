# AI Barista Mock Verification (Phase 10.3.1)

## Executed Scenarios (Isolated `MongoMemoryReplSet`, 0 Live Gemini Calls)

| Scenario | Result | Evidence |
| :--- | :--- | :--- |
| S1 — Conversational greeting | **PASS** | HTTP `200`, assistant reply returned |
| S2 — Budget recommendation `< ₹300` | **PASS** | HTTP `200`, tool `searchMenu`, prices `[200, 250]` (Americano ₹300 excluded) |
| S3 — Product details (`Espresso`) | **PASS** | HTTP `200`, tool `getProductDetails` |
| S4 — Guest `getCart` blocked | **PASS** | `getCart:unauthorized` |
| S4 — Auth `getCart` allowed | **PASS** | `getCart:success` |
| S6 — Voice `addToCart` requires confirmation | **PASS** | `requiresConfirmation: true`, `cartItemsBeforeConfirm: 0` |
| S7 — Owner confirms proposal | **PASS** | HTTP `200`, cart updated to `[{ code: "cappuccino", qty: 2 }]` |
| S7 — Replay same confirmation token | **PASS** | HTTP `409` rejected |
| S14 — Cross-account confirmation (Bob → Alice) | **PASS** | HTTP `409` rejected |
| S17 — Prohibited `placeOrderAndPay` tool | **PASS** | `placeOrderAndPay:rejected` |

## Previously Covered Automated Scenarios

- S5 (multi-turn context), S8 (cancel proposal), S9 (stale/expired confirmation), S10 (voice-origin preservation), S11 (personalized recommendations), S12 (history opt-out), S15 (provider failure/timeout), and S16 (batch confirmation) remain covered by `backend/tests/agent.test.js`, `phase3_1_safety.test.js`, `phase4_personalization.test.js`, and `phase5_voice.test.js` (`117/117` backend passing).

## Local Preview Command

```bash
node backend/scripts/startIsolatedBrowserTest.js --mock-ai
npm run dev -- --port 8081
```
