# Feature 01: Sign in and scope

## Goal

Every request knows exactly who is asking, in which business, and which branches they may see, before any data is
read. The business is never taken from the question, the model or a request parameter.

## Behaviour

- `/sign-in` lists the four demo users from `data/seed.json` as cards: name, business, role, and the names of their
  branches ("Ikeja and Lekki", "Yaba"; the word "branch" never appears on this page). Choosing one
  posts `{ userId }` to `/api/session` and goes to `/`. A line under the title says: "Demo sign-in. Every business
  and figure here is made up."
- The session is an HTTP-only, `SameSite=Lax` cookie `iva_session` holding `userId.expiry.signature`, where the
  signature is HMAC-SHA256 of `userId.expiry` with `SESSION_SECRET` (Node `crypto`), base64url, and expiry is 12 hours as epoch
  milliseconds. The cookie is `Secure` only over https (so tests on http://localhost work). Without a valid
  `SESSION_SECRET` every session route answers 500 with the `SESSION_SECRET` sentence from the architecture. A
  cookie that fails the signature, has expired, or names an unknown user is no session.
- `GET /api/session` returns `{ user: { id, name, role }, business: { name, slug }, branches: [{ id, name }],
  workingIn }`, or 401 `{ error: "You are not signed in. Choose who you are on the sign-in page." }`. `POST` with a
  bad body: 400 `{ error: "Choose who you are from the list." }`; an unknown user: 404
  `{ error: "That person is not in the demo. Choose someone from the list." }`. `DELETE` clears the cookie.
- Every error body is `{ error: "<plain sentence>" }`. `/api/iva` with a bad body: 400 `{ error: "Ask a question of 1
  to 1,000 characters." }`; a `workingIn` that is not theirs: 400 with the branch refusal text below.
- `/` without a session redirects to `/sign-in`.
- A user with no branches cannot sign in: 403 `{ error: "This person has no shop to work in yet. Ask the owner to add
  them to one." }` (no seed user is like this; the rule keeps the code from assuming a branch).
- `/api/session` 401 text is the one above; `/api/iva` 401 text is `Sign in to ask Iva a question.` (architecture).
- The header shows the business name, the person's full name and role ("Adaeze Okafor · Owner"), a **Working in** select, and Sign out.
  - Options: each of the person's branches, plus **All branches** first when they have more than one. A person with
    one branch in a multi-branch business (Chiamaka, Tunde) sees plain text instead of a select: "Working in Ikeja".
  - Default: All branches for an owner with several branches, otherwise their first branch.
  - The choice is kept in `localStorage` per person (`iva.workingIn.<userId>`) and sent with every question. A saved
    value that is not one of the person's choices is ignored.
  - A business with one branch shows no Working in at all (no select, no text) and never the word "branch" (`domain/permissions.md`).

## Scope resolution (`src/server/scope.ts`)

```ts
type Person = { userId: string; name: string; role: "owner" | "manager" | "sales"; businessId: string;
  businessName: string; branches: { id: string; name: string }[]; businessBranchCount: number };
// businessBranchCount: how many branches the whole business has (Tunde has one of Adaeze Stores' two).
// One-branch business (businessBranchCount = 1): the label is the business name.
type Scope = { businessId: string; branchIds: string[]; label: string };   // label: "Ikeja", "All branches (Ikeja and Lekki)", or the business name
function resolveScope(person: Person, requested: string | undefined, workingIn: string): Scope | { refusal: string };
```

- `requested` undefined → use `workingIn`.
- `"all"` (any case) → all of the person's branches.
- A name → the person's branch with that name (case-insensitive, trimmed). Otherwise the refusal
  `You can only see <their branch names joined with " and ">. <requested> is not one of them.`
- One-branch business: the label is the business name.
- `requested` is trimmed; `""` counts as absent. `"all"` for a person with one branch is that branch (label
  "Lekki", never "All branches"). In the `/api/iva` body, though, `workingIn` must be one of the person's Working in
  choices (`"all"` only when they have several), otherwise 400 with the branch refusal text.

## Acceptance

- Signing in as each demo user shows the right business, branches and Working in options.
- A forged cookie (wrong signature), an expired one and an unknown user each get 401 from `/api/session` and
  `/api/iva`.
- `resolveScope(chiamaka, "Lekki", "Ikeja")` returns `{ refusal: "You can only see Ikeja. Lekki is not one of them." }`.
- `resolveScope(adaeze, "Yaba", "all")` returns `{ refusal: "You can only see Ikeja and Lekki. Yaba is not one of them." }`.
- No function in `src/server/services/` accepts a business id from anywhere but a `Scope`.
