# 0008: Voice first, with Gemini's voice

**Decision.** Hey Iva is voice first. The browser's `SpeechRecognition` listens (`en-NG`). Iva speaks with Gemini
TTS: model `gemini-3.8-flash-tts`, prebuilt voice `Sulafat` (described by Google as "Warm"), one short style phrase
"warm, gentle and caring, like a trusted friend". It is called over REST with `fetch` (no SDK, so no new
dependency), unary, and returns WAV. `IVA_VOICE` may name another prebuilt voice.

**Why.** Owners and staff are busy and often on a phone; talking is faster than typing. The browser's own speech
synthesis sounds robotic and varies by device; Gemini gives one warm, natural voice everywhere, with style set in
plain words. The words spoken are made from the written answer by code (`spokenText`), so a spoken figure is always
the written one: promise 1 holds for the voice too.

**Consequences.** `GEMINI_API_KEY` is needed for the voice; without it Iva still answers on screen. `/api/speak`
reads only text the server signed in a `speech` event, so it cannot be used to speak anything else. Speech starts
when the whole answer is written (unary request): a pause of a second or two. Streaming TTS would start sooner; it is
left for later. Do not change the model, voice default or style without saying so and why.
