# Voice Experience Transformation (Phase 10.3)

- Preserved the existing Phase 5 `VoiceAssistant` / `VoiceOrder` Web Speech API integration (`en-IN` default, `en-US` / `en-GB` options, 20s timeout, editable transcript, `inputSource: "voice"`, confirmation-first cart mutations, and opt-in TTS with cleanup).
- Note: Browser speech recognition may use the browser vendor's remote speech service and is never initiated automatically.
