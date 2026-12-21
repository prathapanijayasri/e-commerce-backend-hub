# Sip & Soothe Voice Assistant (`docs/VOICE_ASSISTANT.md`)

## Overview
Phase 5 upgrades the Sip & Soothe voice ordering card into a modular, conversational AI Voice Barista powered by the existing Agentic AI backend (`/api/chat` with `@google/genai` 3.12.0) and browser Web Speech APIs.

## Capabilities
- **Push-to-talk speech recognition** (`en-IN` default, `en-US` and `en-GB` selectable).
- **Live interim & editable final transcripts** (interim results are never auto-submitted to Gemini).
- **Multi-item natural language ordering** reusing the existing 11 controlled agent tools.
- **Explicit server-enforced confirmation** for every voice-originated cart mutation (single and multi-item batches).
- **Opt-in text-to-speech** (auto-speak defaults to OFF) with mute, rate (`0.9x`–`1.2x`), stop, and replay controls.
- **Full text fallback** when Web Speech APIs are unsupported, denied, or offline.
- **Deterministic offline menu fallback** using `parseVoiceOrders` (always routed through confirmation).

## Browser Compatibility
- **Best support:** Chrome, Edge, and Chromium-based browsers (desktop/Android).
- **Limited / unsupported:** Firefox and some mobile browsers lack `SpeechRecognition`; the UI automatically switches to text mode cleanly.
- Browser speech recognition and synthesis may use the browser vendor's remote cloud services; Sip & Soothe does not claim all audio processing is local.
