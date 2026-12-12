@AGENTS.md
@standards.md

## For Claude Code

- Start every session by reading `plan.md` and the files `AGENTS.md` lists, then say which task is next.
- Use the plan as your task list: update the checkboxes in `plan.md` itself as you go, so progress is visible to anyone watching.
- Run commands yourself (`pnpm install`, `pnpm test`, `pnpm build`) and read their output; do not ask the person
  to run them.
- If `pnpm install` or a test needs the network and it fails, say so plainly and continue with what does not need it.
- The Claude API code follows `specs/features/02-conversation.md` exactly. Do not "upgrade" the model, the SDK, the
  thinking or effort settings, or add `temperature` or `tool_choice`.
- Do not start `pnpm dev` in the foreground: run it in the background, or use `pnpm build` to check the app.
