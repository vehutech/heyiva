# Feature 05: The orb and voice

## The orb (milestone 1)

The orb is given: copy `assets/orb/` (params.ts, shape.ts, palette.ts, Orb.tsx, LiveOrb.tsx) into
`src/components/orb/` **unchanged**. Use only `<LiveOrb state=... size=... />`. Do not redraw or restyle it.
Its inline `style` (geometry only) and its hex colours in `palette.ts` are the one exception to `DESIGN.md`'s tokens rule; `ease` and `voiceLevel` are used
by LiveOrb and shape.ts.

### What drives its state

`src/components/orb/useOrbState.ts` maps what is happening to one `OrbState`:

| Happening | OrbState |
|---|---|
| Page open, nothing asked | `idle` |
| Mic recording | `listening` |
| Question sent, until the first `text` event, and again whenever a `state: thinking` event arrives (tools running) | `thinking` |
| `text` events arriving, and while Iva speaks the answer | `responding` |
| `done` with `answered`, for 1.2 s, then `idle` | `done` |
| A `refusal` event or any `notice` (error, cut_off, refused, too_many_steps): from then until the end of that answer, and 2 s after `done`, then `idle`. A refusal **wins over** later `text` events. | `refusing` |

Sizes: 160 px above the empty thread. Once the thread has messages the orb is one fixed `LiveOrb` (160 px), never in
the header: in the middle of the screen while Iva listens or works on a question (until her first word), the thread
dimmed behind it; docked at half size, centred under the header, from her first word on. It glides between the two
(700 ms, `ease-liquid`); the change from the empty state to the thread is a remount (the state keeps blending). The `chat` state (the orb as a pill) is for the film and is not used on the page.

The orb has `aria-label` "Iva is <state>" and a visually hidden live region announces "Iva is thinking" and "Iva
answered" for screen readers. With `prefers-reduced-motion`, LiveOrb holds still.

## Voice (milestone 1: Hey Iva is voice first)

The person speaks to Iva and Iva speaks back. Listening happens in the browser; Iva's voice comes from Gemini TTS
(decision 0008). The written answer is always on screen too, so a failed voice never loses an answer.

### Speaking a question

- The mic is the main control: the large round button at the left of the chat bar (`DESIGN.md`), shown only when
  the browser has `window.SpeechRecognition` or `window.webkitSpeechRecognition`. Without it the chat bar is
  type-only and nothing says so. No audio leaves the browser except through the browser's own recognition.
- Press: stop Iva if she is speaking, then start recognition (`lang: "en-NG"`, `interimResults: true`,
  `continuous: false`); the orb is `listening`; interim words appear in the input as they come. The button shows a
  stop square and its label becomes "Stop listening".
- When recognition ends with a final result, the words stay in the input and are **sent automatically** after 600
  ms unless the person edits them first (any keystroke cancels the auto-send).
- Press again while listening, or Escape: stop and keep the words without sending.
- While an answer is streaming the mic is disabled, as the send button is (Rule 8).
- Errors, in plain words, as a small line under the chat bar:
  - `not-allowed`: "Iva cannot hear you: the browser blocked the microphone. Allow it in the address bar and try again."
  - `no-speech`: "Iva did not hear anything. Press the mic and speak."
  - anything else: "Voice is not working right now. Type your question instead."

### What Iva says (`src/server/iva/speech.ts`)

The model writes one answer; the server turns it into the words to say with **code, never a second model call**, so
a spoken figure is always the written figure (promise 1). `spokenText(answer)`:

1. Drops every line that starts with `From:` (the sources are on screen as chips).
2. Writes each amount the way a person says it: `₦1,248,500` → `1,248,500 naira`; `₦12.50` → `12 naira 50 kobo`;
   `₦0.05` → `5 kobo`; `-₦716,000` → `minus 716,000 naira`. Digits and commas stay (Gemini reads them as numbers).
3. Removes `*`, `_`, `#` and backticks, and joins the lines with a space; trims.
4. Keeps at most 2,000 characters: if longer, cuts after the last `.`, `?` or `!` before 2,000.

When the answer has text (`done` is `answered` or `refused`), `run()` sends
`{ type: "speech", text: spokenText(answer), signature }` just before `done`, where `signature` is HMAC-SHA256 of
`speech.<userId>.<text>` with `SESSION_SECRET`, base64url. Notices are not spoken. No text, no `speech` event.

### Hearing the answer (`POST /api/speak`)

- Body `{ text, signature }` (Zod: text 1 to 2,000 characters, signature non-empty, strict). Checks, in order:
  `SESSION_SECRET` (500, that sentence) → session (401 `Sign in to hear Iva.`) → body and signature for this
  person (400 `Iva only reads out her own answers.`) → `GEMINI_API_KEY` (503
  `Iva's voice is not connected yet: the server has no GEMINI_API_KEY. Add it and restart.`) → Gemini.
- The Gemini request, exactly (Interactions API, unary, returns WAV: 24 kHz, mono, 16-bit PCM):

```ts
await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
  method: "POST",
  headers: { "x-goog-api-key": GEMINI_API_KEY, "content-type": "application/json" },
  body: JSON.stringify({
    model: "gemini-3.8-flash-tts",
    input: [{ type: "user_input", content: [{ type: "text", text,
      annotations: [{ type: "speech_metadata", style: "warm, gentle and caring, like a trusted friend" }] }] }],
    response_format: { type: "audio", mime_type: "audio/wav" },
    generation_config: { speech_config: [{ voice: IVA_VOICE /* default "Sulafat" */ }] },
  }),
  signal: AbortSignal.timeout(20000),
});
```

- The audio is the `data` (base64) of the **last** content item with `type: "audio"` in the steps with
  `type: "model_output"`. The route answers 200 `audio/wav` with those bytes, `cache-control: no-store`.
- Gemini fails (network, timeout, a status that is not 2xx, or no audio): 502
  `Iva's voice is not available right now. The answer is on screen.` The cause is logged on the server.
- The `style` stays this one short phrase: long voice directions make the voice drift (Gemini's own guidance), and
  the text itself is read verbatim, so no direction is ever put in `text`.

### In the browser

- A voice toggle in the header, **on by default**, kept in `localStorage` (`iva.speak`, `"off"` when turned off).
  Labels from `DESIGN.md`.
- When voice is on and a `speech` event arrives, post it to `/api/speak` and play the WAV with an `Audio` element.
  The orb is `responding` while she speaks, then `done`. An error from `/api/speak` shows its `error` text in the
  small line under the chat bar; the answer stays on screen.
- A new question, pressing the mic, or turning the voice off stops her at once.

## Acceptance

- The e2e test asserts `data-orb-state` moves `idle → thinking → responding → done → idle` for a scripted answer, and
  `refusing` for a scripted refusal.
- `tests/speech.test.ts`: `spokenText` on every rule above with exact strings; a `speech` event's signature verifies
  only for the same person and text; `/api/speak` answers each status and exact text above, and with `fetch` stubbed
  sends exactly the request above and returns its audio bytes.
- Voice is checked by hand in Chrome (speech APIs are not available headless): `specs/acceptance.md` V1 to V5.
