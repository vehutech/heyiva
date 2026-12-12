# Workflow: verify a task before marking it done

1. Run the narrowest check first: the test file for what you changed (`pnpm vitest run tests/services.test.ts`).
2. Run `pnpm typecheck`.
3. For anything a person sees: `pnpm build`, then start it (`pnpm start` in the background) and open the page in a
   browser (Playwright screenshot at 1280×800 and 390×844). Look at the screenshot. Fix what does not match
   `DESIGN.md`.
4. For anything Iva says: run `tests/conversation.test.ts`; with a key, ask the matching question from
   `specs/acceptance.md` and compare the figure to the kobo.
5. Mark the task done with evidence: the command and the last lines of its output. If Trackly is installed on the
   machine (it is not a project dependency): `trackly task done tN --evidence "<command>: <result>"`.

A task without evidence is not done.
