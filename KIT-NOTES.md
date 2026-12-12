# Kit notes (rehearsal log for hey-iva-devfest)

Friction, gaps and ambiguities found while building from the kit. Used to re-engineer the kit for the live
DevFest build; delete this file once hey-iva-devfest is produced.

## Found so far

- **t1** Repo was not a git repo; AGENTS.md assumes commits per task. The live kit should either ship as a git repo
  or say `git init` is step zero.
- **t1** `.gitignore` does not ignore `.DS_Store` or agent tool folders (`.claude/`, `.serena/`); a
  `.claude/settings.local.json` would be committed by `git add -A`.
- **t3** `seed.json` `meta` has `generatedBy`, which `domain/seed.md` does not list.
- **t3** Importing `seed.json` widens string unions (`role`, `kind`, `status`) to `string`, so the agent must assert
  the type. The kit could say so (or ship `types.ts`) to save a step on stage.
- **t5** `Scope` is defined in feature 01 / t11 but every service from t5 needs it; the agent has to create it early.
  Moving the type to t3 (data) would remove the forward reference.
- **t5** Typing the answer key in tests is awkward: `expected-answers.json` has per-scope `byCategory` objects with
  different keys, so a single `Record<string, Answers>` cast fails `tsc`. A note in `specs/testing.md` would help.
- **process** CLAUDE.md says "say which task is next" but not whether to wait; the agent paused for permission after
  each task. For the live run, say "continue to the next task without asking unless blocked".
- **t6** A return has no `customerId`; "refunds to their account" must be traced through `saleId` to the sale's
  customer. accounting.md could say so. The seed has no `refund.method: "account"` return, so the answer key never
  exercises that path: a wrong implementation would still pass.
- **product** Hey Iva is meant to be voice-first (speak to Iva, Iva speaks back in a warm, natural female voice).
  The kit has typing first, voice as milestone 2 and browser speech synthesis off by default. product.md, feature 05,
  DESIGN.md and plan.md need rewriting so voice is milestone 1 and spoken replies are the default.
- **voice** Done in heyiva: product.md, feature 02 (prompt rule 9, chat bar), feature 05 (voice section rewritten),
  architecture.md, DESIGN.md, acceptance.md (V1 to V5), plan.md, .env.example, README.md, decision 0008. Copy these
  into the DevFest kit. Gemini TTS docs moved to https://aistudio.google.com/docs/speech-generation; model ids and
  the Interactions API body were checked there on 2026-12-12.
- **t20** Gotcha worth a slide: `useEffect(() => el.scrollIntoView())` crashes the page in current Chromium
  ("destroy is not a function"), because `scrollIntoView` now returns a Promise that React takes as the cleanup.
  The production error is minified (`i is not a function`); running `next dev` showed it at once. Use a block body.
- **t20** DESIGN.md's fixed `h-control-sm` source chip overflows at 360 px when `covers` is long; used
  `min-h-control-sm py-1`. The textarea's global focus ring doubles the chat bar border; put the ring on the bar.
- **t21** Current Chromium has an unprefixed `window.SpeechRecognition` (headless it hears nothing). A browser test
  that fakes recognition must replace both `SpeechRecognition` and `webkitSpeechRecognition`.
