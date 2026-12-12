# 0001: The stack, pinned

**Decision.** Next.js 16.1.6 (App Router, `src/`), React 18.3.1, TypeScript 5.9.3 strict, Tailwind CSS 4.2.1, Zod
3.25.76, `@anthropic-ai/sdk` 0.133.0, lucide-react 0.400.0, Vitest 5.1.2, `@playwright/test` 1.65.2, tsx 4.21.0,
Node 22, pnpm 10. Exact versions in `package.json` (no `^`), and a lockfile committed.

**Why.** These are the versions ivahi runs in production, so every pattern in this kit was proven on them. A live
build has no time to discover a breaking change. `react`/`react-dom` 18.3.1 are what ivahi pins; note that
the App Router runs the React that Next.js 16 bundles (a React 19 build), so the 18 pin mostly supplies the types and
any code outside the App Router. Write ordinary React that works on both; do not change the pin.

**Consequences.** Do not upgrade anything during the build. If an install fails, report it; do not switch versions.
