# 0007: A scripted model for tests and offline runs

**Decision.** `src/server/iva/scripted.ts` is a fake client with the same `beta.messages.stream` shape as the SDK,
following the scripts in `specs/testing.md`. `run()` takes the client as a parameter. `IVA_MODEL=scripted` uses it
in the app.

**Why.** Tests must run with no key and no network and give the same result every time, and they must exercise the
real loop, tools, scope checks and services. Only the model is replaced.

**Consequences.** The scripted client never invents figures either: it copies them from tool results. The screen
shows "Scripted test mode" so nobody mistakes it for Claude.
