# Phase 10.3 Testing

- **New frontend suite:** `src/test/phase10_3AiVoice.test.tsx` (2 tests: Escape dismissal / no auto-send, empty & whitespace rejection).
- **Existing suites preserved:** `agent.test.js`, `phase3_1_safety.test.js`, `phase4_personalization.test.js`, `phase5_voice.test.js`, `agentChatBot.test.tsx`, `phase5Voice.test.tsx`, `phase10_2_1Completion.test.tsx`.
- **Stage A (AI disabled):** `node backend/scripts/startIsolatedBrowserTest.js` → HTTP `503` sanitized message in chat bubble.
- **Stage B (Mock AI enabled):** `node backend/scripts/startIsolatedBrowserTest.js --mock-ai` → `"Recommend something under 300 rupees."` and `"Show my cart."` execute real backend tools against isolated MongoDB with zero live Gemini calls.
