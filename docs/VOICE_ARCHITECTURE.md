# Voice Assistant Architecture (`docs/VOICE_ARCHITECTURE.md`)

## Frontend Structure
- `src/types/voice.ts` — Voice state machine (`idle`, `requesting_permission`, `listening`, `processing`, `awaiting_confirmation`, `speaking`, `success`, `error`, `unsupported`), locale options, confirmation and message contracts.
- `src/hooks/useSpeechRecognition.ts` — Web Speech API lifecycle, 20s recording timeout, duplicate-submit guard, error mapping, unmount abort cleanup.
- `src/hooks/useSpeechSynthesis.ts` — Browser TTS wrapper, opt-in `autoSpeak`, safe text sanitization (`sanitizeTextForSpeech`), voice selection, rate control, cancel on unmount.
- `src/hooks/useVoiceConversation.ts` — Reuses `POST /api/chat` (`inputSource: "voice"`), `POST /api/chat/confirm`, `POST /api/chat/confirm-batch`, and `POST /api/chat/confirm/cancel`. Coordinates recognition/synthesis to prevent feedback loops and clears private state on logout/account switching.
- `src/components/voice/`
  - `VoiceAssistant.tsx` — Main container.
  - `VoiceStatus.tsx` — `aria-live="polite"` status indicator and alert feedback.
  - `VoiceControls.tsx` — Push-to-talk mic, cancel, editable input, locale & TTS controls.
  - `VoiceTranscript.tsx` — Conversation transcript, product cards, replay & retry buttons.
  - `VoiceOrderSummary.tsx` — Confirmation review panel (products, unit prices, subtotal, availability, Confirm / Edit / Cancel).
- `src/components/VoiceOrder.tsx` — Thin wrapper preserving the existing `MenuSection.tsx` prop contract.

## Backend Integration
- `backend/ai/agentState.js` — Tracks `inputSource` (`"text"` | `"voice"`) and `pendingConfirmations[]`.
- `backend/ai/toolExecutor.js` — Forces server-side confirmation for all voice-originated mutations and enriches confirmation payloads with authoritative DB product names, unit prices, subtotals, and availability.
- `backend/ai/baristaAgent.js` — Exports `executeConfirmedBatch` and `cancelConfirmations` alongside `runBaristaAgent` and `executeConfirmedAction`.
- `backend/routes/chat.js` — Validates `inputSource`, exposes `POST /api/chat/confirm-batch` and `POST /api/chat/confirm/cancel` behind `verifyToken` and rate limiting.
- `backend/ai/responseFormatter.js` — Emits `inputSource` and `pendingConfirmations` while keeping `confirmation` and `requiresConfirmation` backward compatible.
