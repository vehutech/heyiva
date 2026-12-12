# Accounting: every figure, exactly

Every figure Hey Iva can say is defined here, as a formula over the facts in `data/seed.json` (plus any confirmed
drafts). The services in `src/server/services/` implement these formulas and nothing else. The language model never
computes a figure: it quotes what a service returned.

`specs/expected-answers.json` holds the right answer for every figure below, for every branch and period, worked out
by an independent implementation. The service tests compare against it to the kobo.

## Conventions

- **Money** is an integer number of kobo. Sum integers; never divide money except where stated; never round.
- **Scope** is a set of branches of one business: one branch, or all of the business's branches the person may see.
  Every formula filters facts to the scope first. "All branches" = the sum of the branches.
- **Day of a fact** = the first 10 characters of its `at` timestamp (all timestamps are written in Lagos time,
  `+01:00`). A fact is "in a period" when its day is on or after `from` and on or before `to` (both inclusive).
- **As of a day** = every fact whose day is on or before that day, plus the opening position.
- **Line total** = quantity × unitPrice. **Sale total** = the sum of its line totals.
- Only `completed` sales count anywhere. `voided` sales are only ever counted, never summed.

## Sales summary (for a scope and period)

| Figure | Formula |
|---|---|
| salesCount | number of completed sales in the period |
| grossSales | sum of the totals of completed sales in the period |
| voidedCount | number of voided sales in the period |
| returnsCount, returnsValue | number of returns in the period; sum of their `refund.amount` |
| **netSales** | grossSales − returnsValue |
| paidAtSale | sum of the payments on completed sales in the period |
| onAccount | grossSales − paidAtSale (credit given to customers on these sales) |
| perBranch | the same figures for each branch in the scope (only when the scope has more than one branch) |

"How much did we sell" is **netSales**.

## Profit and loss (for a scope and period)

| Figure | Formula |
|---|---|
| netSales | as above |
| costOfGoodsSold | Σ over completed sales in the period of quantity × the product's `unitCost`, less Σ over returns in the period of returned quantity × `unitCost` |
| **grossProfit** | netSales − costOfGoodsSold |
| stockWrittenOff | Σ over stock adjustments in the period of (−quantity) × `unitCost` |
| expenses | sum of expense amounts in the period |
| **netProfit** | grossProfit − stockWrittenOff − expenses |

Cost price is fixed per product for the demo period (decision 0004): every purchase in the seed is at the product's
`unitCost`, so cost of goods sold is exact without lot tracking. There is no VAT (decision 0004).

## Money position (for a scope, as of a day)

For each money account in the scope, **balance** = its opening amount
+ payments into it on completed sales
+ customer payments into it
+ transfers into it
− refunds paid from it (returns with `refund.accountId` = it)
− purchase payments from it
− supplier payments from it
− expenses paid from it
− transfers out of it,
counting every fact as of the day.

| Figure | Formula |
|---|---|
| cashInTill | sum of balances of `till` accounts in the scope |
| cashAtBank | sum of balances of `bank` accounts in the scope |
| total | cashInTill + cashAtBank |
| accounts | each account's name, kind and balance |
| owedToSuppliers | see below |

## What customers owe (for a scope, as of a day)

For each customer, at each branch in the scope: opening balance at that branch
+ (sale total − payments) for each completed sale to them at that branch
− refunds to their account (`refund.method` = `account`) at that branch
− customer payments at that branch,
as of the day, summed over the branches in the scope. List only customers whose balance is above zero, largest
first, with their credit limit. A credit limit applies at each branch separately: across All branches the summed
balance may be above one branch's limit without anyone being over their limit. **totalOwed** = the sum.

## What we owe suppliers (for a scope, as of a day)

For each supplier, at each branch in the scope: opening balance + (purchase cost − amount paid on the purchase) for
each purchase − supplier payments, as of the day. Purchase cost = Σ quantity × the purchase line's `unitCost` (the fact; equal to the product's in the seed). List suppliers above zero;
**totalOwed** = the sum.

## Expenses (for a scope and period)

total = sum of expense amounts in the period; byCategory = the same sum per category.

**Expense comparison** (two periods): each period's total and byCategory, and **difference** = current total −
previous total (a negative difference means less was spent). The service computes the difference; Iva never does.

## Stock levels (for a scope, now)

For each product of the business, **quantity** = opening stock in the scope
− quantities on completed sales
+ quantities returned
+ quantities purchased
+ stock adjustments (already signed),
as of today (every fact whose day is on or before today; in the seed that is every fact).

| Figure | Formula |
|---|---|
| quantity (scope) | the sum of the quantities at each branch in the scope |
| byBranch | each branch's quantity (only when the scope has more than one branch) |
| reorderLevel | the product's `reorderLevel`, which applies at each branch |
| low, lowAt | a product is low at a branch when that branch's quantity ≤ reorderLevel; `lowAt` lists those branches; `low` is true when `lowAt` is not empty. A shortage at one branch is never hidden by stock at another. |
| valueAtCost | quantity × unitCost |
| totals | unitsInStock (Σ quantity), valueAtCost (Σ), lowCount, and the low products (with their branches when the scope has more than one) |

## What a confirmed stock-in draft adds

A confirmed draft becomes a purchase fact: lines at the product's `unitCost`, no payment (owed to the supplier),
dated when it was confirmed. It then counts in stock levels and in what we owe suppliers exactly like a seed purchase.
