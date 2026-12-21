# Voice Assistant Testing (`docs/VOICE_TESTING.md`)

## Automated Tests
- **Backend (`backend/tests/phase5_voice.test.js`):** Isolated `MongoMemoryReplSet` with mocked Gemini responses. Covers mandatory voice confirmation, multi-item batch confirmation, replay rejection (`409`), cross-user isolation (`409`), cancellation ownership, stale cart rejection (`CONFIRMATION_STALE`), prompt injection rejection, guest `LOGIN_REQUIRED`, request-wide history opt-out (`HISTORY_OPTED_OUT`), and backward-compatible text chat.
- **Frontend (`src/test/phase5Voice.test.tsx`):** Vitest + React Testing Library with mocked `SpeechRecognition`. Covers unsupported browser text fallback, TTS sanitization, interim vs. final transcript handling, duplicate `onend` prevention, unmount `abort()` cleanup, permission denied error state, and multi-item confirmation summary with Confirm / Edit / Cancel controls.

## Running Verification
```bash
npm run lint
npx tsc -p tsconfig.app.json --noEmit
npm test
npm --prefix backend test
npm run build
```

## Manual Browser Checklist
1. Open the homepage in Chrome/Edge and locate **Voice Barista** in the Menu section.
2. Confirm status reads **Ready** and no microphone starts automatically.
3. Click the mic button, grant permission, say `"Two cappuccinos and one espresso"`, and verify live interim text followed by final submission.
4. Confirm the review panel displays authoritative prices, subtotal, availability, **Confirm**, **Edit**, and **Cancel**.
5. Test **Cancel**, **Edit**, and **Confirm** (when logged in) and verify the cart badge updates only after confirmation.
6. Test **Auto-speak**, **Mute**, **Rate**, and **Replay** controls.
7. Verify a private request (e.g., `"Show my previous orders"`) is never auto-spoken aloud.
8. Log out and confirm private voice transcript and pending confirmations clear immediately.
9. Test in a browser without `SpeechRecognition` (or after denying mic permission) and verify the text input fallback works.

## Known Limitations
- Web Speech API accuracy varies by browser, accent, and background noise.
- Automated tests mock browser speech APIs and Gemini responses; live audio latency is not measured in CI.
- No live Gemini API calls are executed without explicit approval.
