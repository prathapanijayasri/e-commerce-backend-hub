# Voice Privacy & Security (`docs/VOICE_SECURITY.md`)

## Privacy Guarantees
- **No audio storage:** Sip & Soothe never records, stores, or uploads raw audio to our servers.
- **No voiceprints / background listening:** Microphone activates only on explicit user click; no speaker identification or continuous listening is implemented.
- **Vendor disclosure:** UI discloses that browser speech recognition/synthesis may use the browser vendor's remote services.
- **Safe TTS:** Raw JSON, markdown, stack traces, and internal metadata are stripped before speaking; private responses (orders/cart/checkout) are never auto-spoken.
- **Account isolation:** Private voice transcript, pending confirmations, and active speech clear immediately on logout or token change.

## Security Guarantees
- **Server-enforced confirmation:** Setting `inputSource: "voice"` forces every cart mutation (`addToCart`, `updateCart`, `removeFromCart`) to create a short-lived, single-use `AgentConfirmation` bound to `userId`, exact canonical `productCode`, exact `quantity`, and `cartSnapshotVersion`.
- **Batch & replay protection:** `POST /api/chat/confirm-batch` atomically claims each confirmation once (`status: "consumed"`), rejects expired/replayed/cross-user/stale confirmations with HTTP `409`, and preserves `AgentMutationReceipt` idempotency.
- **Cancellation ownership:** `POST /api/chat/confirm/cancel` only cancels pending confirmations belonging to `req.user.id`.
- **Prompt injection & privacy preserved:** Existing 3-state intent gate, max quantity (`20`), guest restrictions (`LOGIN_REQUIRED`), and request-wide history opt-out (`HISTORY_OPTED_OUT`) remain strictly enforced.
- **Guest safety:** Guests never hit private backend cart/order endpoints; offline menu proposals use explicit local confirmation only.
- **No order creation or payment:** Voice confirmation only updates the cart — checkout remains a separate demo review step.
