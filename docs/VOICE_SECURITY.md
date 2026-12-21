# Voice Privacy & Security (`docs/VOICE_SECURITY.md`)

## Privacy Guarantees
- **No audio storage:** Sip & Soothe never records, stores, or uploads raw audio to our servers.
- **No voiceprints / background listening:** Microphone activates only on explicit user click; no speaker identification or continuous listening is implemented.
- **Vendor disclosure:** UI discloses that browser speech recognition/synthesis may use the browser vendor's remote services.
- **Safe TTS:** Raw JSON, markdown, stack traces, and internal metadata are stripped before speaking; private responses (orders/cart/checkout) are never auto-spoken.
- **Account isolation:** Private voice transcript, pending confirmations, and active speech clear immediately on logout or token change.

## Security Guarantees
- **Server-enforced confirmation:** Setting `inputSource: "voice"` forces every cart mutation (`addToCart`, `updateCart`, `removeFromCart`) to create a short-lived, single-use `AgentConfirmation` bound to `userId`, server-generated `proposalId`, exact canonical `productCode`, exact `quantity`, `reviewedUnitPriceMinor` (integer paise), and `cartSnapshotVersion`.
- **Proposal binding & exact membership:** `POST /api/chat/confirm-batch` rejects duplicate confirmation IDs (`400 DUPLICATE_CONFIRMATION_IDS`), legacy confirmations lacking `proposalId` (`409 LEGACY_CONFIRMATION`), mixed proposals (`409 MIXED_PROPOSALS`), incomplete proposal membership (`409 INCOMPLETE_PROPOSAL`), and stale cart snapshots (`409 CONFIRMATION_STALE`) before claiming or mutating any item.
- **Price & stock prevalidation:** Both single and batch confirmation handlers revalidate live MongoDB prices, availability, and `demoStock` before any mutation. If any item's price changed from `reviewedUnitPriceMinor`, the entire proposal is cancelled (`409 PRICE_CHANGED` with `priceChanges[]`) and fresh confirmation is required. Predictable stock failures return `409 INSUFFICIENT_STOCK` with zero mutations.
- **Replay protection & atomicity:** Confirmations are atomically claimed once (`status: "consumed"`), and each item executes its own MongoDB transaction (`AgentMutationReceipt` idempotency). Batch execution is individually atomic per item (not a single cross-item transaction). Any unexpected concurrent failure returns accurate `batchResults` (`succeeded`, `failed`, `skipped`).
- **Cancellation ownership:** `POST /api/chat/confirm/cancel` only cancels pending confirmations belonging to `req.user.id`.
- **Prompt injection & privacy preserved:** Existing 3-state intent gate, max quantity (`20`), guest restrictions (`LOGIN_REQUIRED`), and request-wide history opt-out (`HISTORY_OPTED_OUT`) remain strictly enforced.
- **Guest safety:** Guests never hit private backend cart/order endpoints; offline menu proposals use explicit local confirmation only.
- **No order creation or payment:** Voice confirmation only updates the cart — checkout remains a separate demo review step.
