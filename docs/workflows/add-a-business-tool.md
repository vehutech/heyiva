# Workflow: add a business tool

1. Define the figure in `domain/accounting.md` first: the formula over facts, the scope, the period.
2. A person adds the expected figures to `tools/generate-seed.ts` and runs `pnpm seed` to regenerate
   `specs/expected-answers.*`. Never type expected figures by hand.
3. Write the service in `src/server/services/` taking a `Scope` and the period; extend `tests/services.test.ts`.
4. Add the tool to the end of `TOOLS` (appending keeps the prompt cache prefix): name, description, JSON schema with
   `eager_input_streaming: true`, Zod schema, report label, permission.
5. Add its permission to `domain/permissions.md` and the refusal case to `tests/tools.test.ts`.
6. Add a script to the scripted client and a case to `tests/conversation.test.ts`.
7. Add the question to `specs/acceptance.md`.
