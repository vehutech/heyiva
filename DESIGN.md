# DESIGN.md: how Hey Iva looks and moves

Dark, calm, one liquid orb. The page is a quiet room and the orb is the only thing that moves on its own.

## Tokens only

Every style comes from `assets/brand/tokens.css` through Tailwind classes. Tailwind's own palette, type scale, radii
and shadows are switched off there, so `bg-blue-500`, `text-2xl` or `rounded-3xl` do not exist. Never an arbitrary
value (`bg-[#123456]`, `text-[17px]`, `p-[13px]`), never an inline colour. Spacing uses Tailwind's normal scale
(`p-4`, `gap-3`). The only hex values outside tokens.css are in `assets/orb/palette.ts`.

| Use | Class |
|---|---|
| Page | `bg-canvas text-primary font-sans` |
| Header, chat bar, cards | `bg-surface border border-line rounded-xl` |
| Iva's message | `bg-raised text-primary rounded-lg` (top-left corner `rounded-tl-sm`) |
| The person's message | `bg-brand text-on-brand rounded-lg` (top-right corner `rounded-tr-sm`) |
| Supporting text | `text-secondary text-small`; hints `text-tertiary text-caption` |
| Title "Hey Iva" | `font-display text-display` |
| Source chip | `bg-brand-deep text-brand-soft text-caption rounded-full px-3 h-control-sm` |
| Example chip | `bg-raised text-secondary text-small rounded-full px-4 h-control-sm hover:text-primary` |
| Primary button (Send, Confirm) | `bg-brand text-on-brand hover:bg-brand-hover rounded-full h-control-md` |
| Secondary button (Discard, Sign out) | `border border-line text-secondary hover:bg-raised rounded-full h-control-md` |
| Mic button (the main control) | `bg-brand text-on-brand hover:bg-brand-hover rounded-full h-control-lg w-control-lg`; listening: `bg-accent` |
| Voice toggle (header) | icon button, `text-secondary hover:text-primary h-control-sm w-control-sm rounded-full` |
| Notice card | `bg-surface border border-line text-secondary rounded-lg` (calm: never red) |
| "Recorded" | `text-success` |
| Figures in a draft table | `font-mono` |

## Fonts

`@fontsource-variable/geist`, `/inter`, `/jetbrains-mono`, imported once in `src/app/layout.tsx`. Geist for the title
and the brand line, Inter for everything else, JetBrains Mono for figures in the draft table only.

## Layout

```
┌───────────────────────────────────────────────────────────┐
│ [ivahi logo]  Adaeze Stores        Working in [All ▾]     │  header: h-16, glass (bg-surface/60, backdrop-blur)
│          Saturday, 12 December 2026  Adaeze Okafor · Owner │
├───────────────────────────────────────────────────────────┤
│                          ( orb 160 )                       │  empty state, centred
│                           Hey Iva                          │
│       Ask about your sales, stock, money or who owes you.  │
│      [How much did we sell today?] [What is running low?]  │  chips wrap, max-w-2xl
│                                                            │
│  thread, max-w-3xl, centred; Iva left, person right        │
│   ( orb, docked centre; in the middle while Iva works )   │
│        Reading the Sales report   (status under the orb)   │
├───────────────────────────────────────────────────────────┤
│  ( MIC )  [ Ask Iva about your business…            (➤) ]  │  chat bar: sticky bottom, max-w-3xl
└───────────────────────────────────────────────────────────┘
```

- Mobile first: works at 360 px wide. Under 640 px the header's second line and the logo hide, the words "Working
  in" become screen-reader only (the select stays), and the business name may truncate.
- Widths: Tailwind's container scale (`max-w-xl`, `max-w-2xl`, `max-w-3xl`) is left on deliberately; use it for
  message and column widths. No arbitrary widths.
- Role labels: Owner, Manager, Sales.
- The "Scripted test mode" chip is always visible: in the header from 640 px up, under the subtitle below that.
- The thread scrolls; the chat bar stays at the bottom; new messages scroll into view.
- The ivahi logo is `assets/brand/ivahi-logo-white.svg` (copy to `public/brand/`), 24 px high. Favicon:
  copy `assets/brand/ivahi-mark-on-dark.svg` to `src/app/icon.svg` (Next.js picks it up).

## The orb

Given in `assets/orb/` and specified in `specs/features/05-voice-and-orb.md`. Its states:

| State | Looks like | When |
|---|---|---|
| idle | slow breathing, soft swirl | waiting |
| listening | ripples that follow the voice | the mic is on |
| thinking | three droplets split off and orbit, fast swirl | from send to the first word |
| responding | brighter, quick ripples | words arriving or being spoken |
| done | settles, slow | just answered |
| refusing | dims and calms, never red | a refusal or an error |

## Motion

- Less is more. New messages and the empty state rise in (`materialize`, 420 ms, `src/app/motion.css`). Nothing
  else animates except the orb, its glide between centre and dock, the caret, and two faint aurora lights behind the
  page that drift over 60 s. No rings, sparks, ripples, shimmer or spinning borders.
- While text streams, a caret blinks at its end (`animate-caret`, 1 s, from tokens.css).
- `prefers-reduced-motion`: the orb holds still and messages appear without rising (tokens.css handles the CSS).

## Copy

| Place | Text |
|---|---|
| Title | Hey Iva |
| Subtitle | Ask about your sales, stock, money or who owes you. |
| Placeholder | Ask Iva about your business… |
| Mic button label | Speak to Iva (listening: Stop listening) |
| Voice toggle label | Iva speaks her answers (on) / Iva's voice is off (off) |
| Hint under the subtitle | Press the mic and ask, or type. |
| Status while a tool runs | Reading the <report label> (under the orb, in the middle or docked) |
| Answer footer | From: <reports> (from the model) and the source chips |
| Sign-in title | Who is using Iva? |
| Sign-in note | Demo sign-in. Every business and figure here is made up. |
| Scripted chip | Scripted test mode |

Rules: no long dash anywhere a person reads; never the words "AI", "chatbot" or "assistant powered by"; "branch"
only when the business has more than one; naira as `₦1,248,500`.

## Accessibility

Every button has a label (icon buttons: `aria-label`). The thread is a `role="log"` with `aria-live="polite"`.
Contrast: text on `canvas`, `surface` and `raised` uses `primary` or `secondary` only; `tertiary` only for hints.
Keyboard: Tab reaches every control; Enter sends; Escape stops the mic.
