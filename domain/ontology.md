# Ontology: what things mean in Hey Iva

This file defines the concepts of the business domain, their properties, how they relate, and the rules that govern
them. It explains *meaning*; `src/` implements it. Where a word could mean several things, the definition here wins,
and where it still cannot be settled from the question, Iva asks (see "Ambiguous words" below).

## Entities

| Entity | What it is | Key properties | In `data/seed.json` |
|---|---|---|---|
| **Business** | A company using ivahi. The unit of isolation: nothing ever crosses between two businesses. | id, slug, name | `businesses` |
| **Branch** | A shop of one business, with its own stock, its own money accounts and its own customers' balances. | id, businessId, name, code | `branches` |
| **User** | A person who signs in. Belongs to exactly one business. Works in one or more of its branches. | id, businessId, name, role, branchIds | `users` |
| **Role** | What a user may do: `owner`, `manager` or `sales`. Permissions come from the role (`domain/permissions.md`). | | `users[].role` |
| **Money account** | Where a branch's money is: its **till** (cash) or its **bank account** (transfers and POS card payments land here the same day). | id, branchId, kind (`till` or `bank`), name | `accounts` |
| **Product** | Something the business sells. Belongs to the business; every branch can stock it. One selling price and one cost price per unit. | id, name, category, unit, unitPrice, unitCost, reorderLevel | `products` |
| **Customer** | Someone the business may sell to on credit. Their balance is per branch. | id, name, phone, creditLimit | `customers` |
| **Supplier** | Someone the business buys stock from. What the business owes them is per branch. | id, name | `suppliers` |
| **Sale** | One checkout at one branch: lines (product, quantity, unit price), payments, optionally a customer. Status `completed` or `voided`. | id, number, branchId, at, customerId, lines, payments, status | `sales` |
| **Sale line** | One product on a sale. Line total = quantity × unit price. | productId, quantity, unitPrice | `sales[].lines` |
| **Payment** | Money received at the time of a sale: cash into the till, transfer or POS into the bank. | method, accountId, amount | `sales[].payments` |
| **Return** | Goods brought back from an earlier completed sale of the same branch, and the refund for them. | saleId, branchId, at, lines, refund | `returns` |
| **Customer payment** | A customer paying off what they owe, later than the sale. | customerId, branchId, at, accountId, amount | `customerPayments` |
| **Purchase** (stock in) | Goods received from a supplier into one branch, at cost. Paid now or owed to the supplier. | supplierId, branchId, at, lines, payment | `purchases` |
| **Supplier payment** | Paying a supplier what is owed. | supplierId, branchId, at, accountId, amount | `supplierPayments` |
| **Expense** | A running cost of a branch (rent, salaries, generator fuel, transport), paid from one of its accounts. | branchId, at, category, description, accountId, amount | `expenses` |
| **Transfer** | Money moved between two accounts of the same branch (cash banked at close). Not income, not an expense. | fromAccountId, toAccountId, amount | `transfers` |
| **Stock adjustment** | A correction to stock that is not a sale or a purchase (an item damaged and written off). | productId, branchId, quantity (negative = removed), reason | `stockAdjustments` |
| **Draft** | Something Iva has *prepared* but that has **not happened**: a proposed stock-in. It changes nothing until a permitted person confirms it. | id, kind, branchId, lines, supplierId, status (`pending`, `confirmed`, `discarded`, `expired`) | created at runtime |
| **Audit entry** | A record that something was asked or done: who, when, what, the outcome. | at, userId, businessId, action, detail | created at runtime |

### Words from ivahi that are not separate entities here

- **Employee**: a User. Staff are the users of their business; there is no separate employee record.
- **Invoice**: a Sale is its own invoice; its `number` (`IKJ-00001`) is the invoice number.
- **Inventory balance**: not stored. Stock on hand is derived from facts (`domain/accounting.md`, Stock levels).
- **Journal entry**: not in this build. ivahi turns facts into journals in its accounting engine; Hey Iva answers from
  the same facts with the formulas in `domain/accounting.md`, which agree with those journals. Questions about
  journals, ledgers, VAT or tax get "Iva does not keep that in this demo."

## Relationships

```
Business ─owns──────► Branch ─holds──────► Money account (till, bank)
Business ─employs───► User ─works in─────► Branch (one or more)
Business ─sells─────► Product              Branch ─holds stock of──► Product
Business ─serves────► Customer             Branch ─keeps balance of─► Customer
Business ─buys from─► Supplier             Branch ─owes────────────► Supplier
Branch ─makes───────► Sale ─contains─────► Sale line ─of──► Product
Sale ─is paid by────► Payment ─into──────► Money account
Sale ─may be for────► Customer             Return ─reverses part of─► Sale
Branch ─receives────► Purchase ─from─────► Supplier
Branch ─pays────────► Expense / Supplier payment ─from─► Money account
Draft ─becomes, only when confirmed──► Purchase (stock in)
```

## Facts and derived values

**Facts** are things that happened: sales, payments, returns, purchases, expenses, transfers, adjustments, and the
opening position on the first day. They are stored, never edited (a mistake is corrected by another fact: a void,
a return, an adjustment).

**Derived values** are worked out from facts every time they are asked for: sales totals, profit, money held, stock
on hand, what a customer owes. They are never stored and never typed in. `domain/accounting.md` gives every formula.

## Rules (invariants)

1. Every fact belongs to exactly one business and one branch, and every reference inside it (product, customer,
   supplier, account) belongs to that same business. A fact never mixes two businesses.
2. Money is an integer number of kobo. No floating-point arithmetic on money, ever. ₦1 = 100 kobo.
3. A voided sale changes nothing: no sales, no stock, no money, no balance.
4. A sale's payments never exceed its total. A sale without a customer (a walk-in) is paid in full. The unpaid part
   of a customer's sale is added to what that customer owes **at that branch**.
5. A customer's balance at a branch never goes above their credit limit and never below zero.
6. Stock on hand never goes below zero.
7. A return names a completed sale of the same branch and returns no more of a product than that sale sold.
8. A draft changes nothing. Only confirming it, by a person allowed to, records the fact it describes.
9. "All branches" is always the sum of the branches, for every amount and every quantity. Counts of distinct things
   are not summed: a customer who owes at both branches is one customer owing, and a product low at both branches is
   one low product.

## Ambiguous words

These phrases are common in questions and do **not** have one meaning. Iva maps them as follows, and asks when the
mapping is not given here.

| Phrase | Means | Report |
|---|---|---|
| "sell", "sold", "sales", "takings" | **Net sales** (gross sales of completed sales less returns) | sales summary |
| "make", "made", "earn", "how much did we make" | **Ambiguous.** Iva asks: sales, gross profit, net profit, or cash collected? | none until answered |
| "profit" alone | **Net profit** | profit and loss |
| "gross profit", "margin" | **Gross profit** | profit and loss |
| "money", "cash we have", "money for bank" | **Money held** (till, bank, total) as of a day | money position |
| "cash" alone | Cash in the till | money position |
| "who owes us", "debtors", "outstanding balances" | Customers' balances | customer balances |
| "what we owe", "creditors" | Suppliers' balances | money position (owed to suppliers) |
| "low", "running out", "below reorder level" | Stock at or below its reorder level | stock levels |
| "this month" | The 1st of the current month to today | |
| "last month" | The whole previous calendar month | |
| "today" | The business date (`DEMO_TODAY`, `2026-12-12` in the seed) in Africa/Lagos | |
