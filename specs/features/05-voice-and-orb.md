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
| Mic recording (milestone 2) | `listening` |
| Question sent, until the first `text` event, and again whenever a `state: thinking` event arrives (tools running) | `thinking` |
| `text` events arriving | `responding` |
| `done` with `answered`, for 1.2 s, then `idle` | `done` |
| A `refusal` event or any `notice` (error, cut_off, refused, too_many_steps): from then until the end of that answer, and 2 s after `done`, then `idle`. A refusal **wins over** later `text` events. | `refusing` |

Sizes: 160 px above the empty thread; 56 px in the header once the thread has messages. It is a second `LiveOrb`
in the header slot (a remount: the size jumps, the state keeps blending). Do not build a portal or overlay for it. The `chat` state (the orb as a pill) is for the film and is not used on the page.

The orb has `aria-label` "Iva is <state>" and a visually hidden live region announces "Iva is thinking" and "Iva
answered" for screen readers. With `prefers-reduced-motion`, LiveOrb holds still.

## Voice (milestone 2)

### Speaking a question

- A mic button in the chat bar, shown only when the browser has `window.SpeechRecognition` or
  `window.webkitSpeechRecognition`. No other speech service and no audio leaves the browser except through it.
- Press: start recognition (`lang: "en-NG"`, `interimResults: true`, `continuous: false`); the orb is `listening`;
  interim words appear in the input as they come. The mic button shows a stop square.
- When recognition ends with a final result, the words stay in the input and are **sent automatically** after 600
  ms unless the person edits them first (any keystroke cancels the auto-send).
- Press again while listening: stop and keep the words without sending.
- Errors, in plain words, as a small line under the chat bar:
  - `not-allowed`: "Iva cannot hear you: the browser blocked the microphone. Allow it in the address bar and try again."
  - `no-speech`: "Iva did not hear anything. Press the mic and speak."
  - anything else: "Voice is not working right now. Type your question instead."

### Hearing the answer

- A speaker toggle in the header ("Read answers aloud"), off by default, kept in `localStorage` (`iva.speak`).
- When on, at `done` with `answered`, speak the answer's text **without** its "From:" line with
  `window.speechSynthesis` (an `en-NG` voice if the browser has one, otherwise the default). The orb is `responding`
  while it speaks. A new question or pressing the toggle stops speech.

## Acceptance

- The e2e test asserts `data-orb-state` moves `idle → thinking → responding → done → idle` for a scripted answer, and
  `refusing` for a scripted refusal.
- Voice is checked by hand in Chrome (speech APIs are not available headless): the mic appears, speaking "How much
  did we sell today" fills the input and sends.
