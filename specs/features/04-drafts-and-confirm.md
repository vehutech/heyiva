# Feature 04: Drafts and Confirm (milestone 2)

## Goal

Iva can prepare a change but never make it. "Add 20 cartons of milk to Ikeja stock" becomes a draft card; only the
person's Confirm records it, and only if they are still allowed to.

## Flow

1. The model calls `prepare_stock_in` (feature 03). Checks: Zod → branch (one branch, not "all") → permission
   `drafts.stock_in` → each item's product matched by `domain/inventory.md` (ambiguous or unknown: the tool returns
   candidates or `notFound` and no draft is made) → supplier (named, matched by the same word rule against the
   business's suppliers; or the usual supplier at that branch; no usual supplier and none named: the tool returns
   `{ "question": "Which supplier delivered it?", "suppliers": [...] }`).
2. `server/drafts.ts` stores the draft in the `drafts` table: `{ id: "drf_" + random, businessId, branchId, createdBy,
   createdAt, supplierId, lines: [{ productId, quantity, unitCost }], status: "pending" }`, valid for 30 minutes.
3. The tool result is `{ report: "Stock-in draft", covers: "<branch>, <today>", draftId, supplier, lines:
   [{ product, unit, quantity, unitCost: Money, lineTotal: Money, stockNow: number, stockAfter: number }],
   total: Money, owedToSupplierNow: Money, owedToSupplierAfter: Money, note: "Nothing is recorded until the person presses Confirm." }`.
   The loop also sends the browser a `draft` event with the same view.
4. Iva's text says it prepared a draft and that nothing changes until they confirm.
5. The browser shows a **DraftCard**: title "Stock in: <branch>", supplier, a row per line (product, quantity and
   unit, cost), total, "Stock after", "Owed to <supplier> after", and two buttons: **Confirm** and **Discard**. A
   footnote: "Demo business: every figure here is made up."
6. Confirm posts `{ action: "confirm" }` to `/api/drafts/<id>`. The server, in order: session → draft exists, is
   pending, belongs to the session's business, not expired → the person **still** has `drafts.stock_in` and the
   branch → inserts a purchase fact (with its lines, in one transaction with the status change) `{ id: "pur_d" + n, businessId, branchId, supplierId, at: now in Lagos time
   (date = today), lines, payment: null }` → status `confirmed`, audit entry. Answer `200 { status: "confirmed",
   stockAfter, owedToSupplierAfter }`.
7. Discard: status `discarded`, audit entry, nothing else.
8. Afterwards the card shows "Recorded" or "Discarded" and its buttons are gone. A second confirm returns
   `409 { error: "This draft was already confirmed." }` (or `discarded`, or `expired`: "This draft has expired. Ask Iva to prepare it again.").

Errors are plain words: `404 "This draft does not exist."`, `403` with the permission refusal text from
`domain/permissions.md`.

## Effect on the figures

A confirmed draft is a purchase like any in the seed (`domain/accounting.md`): stock rises by each quantity, and what
is owed to the supplier rises by the total. Sales, profit and money do not change.

## Acceptance (Adaeze, working in Ikeja)

- "Add 20 cartons of milk to Ikeja stock" → one draft: Milk 1L (carton of 12), 20 cartons at ₦18,900 = ₦378,000,
  supplier Coastal Distributors, stock now 11 → after 31, owed to Coastal Distributors ₦0 → ₦378,000.
- Before Confirm, `get_stock_levels { product: "milk", branch: "Ikeja" }` still says 11.
- After Confirm: 31; `get_money_position { branch: "Ikeja" }` owed to suppliers is ₦1,194,000 (₦816,000 + ₦378,000).
- Chiamaka asking the same gets `You do not have permission to add stock. Ask the owner or a manager.` and no draft.
- Confirm by a session from another business → 404. Confirm twice → 409.
