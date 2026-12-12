# Feature 03: Business tools

## Goal

Iva reaches the records only through these tools. Each tool checks scope and permission, calls one service, and
returns figures already formatted, so the model has nothing to compute.

## Shared rules (`src/server/iva/tools.ts`)

- Tools are defined **in this order, with this exact text**, so the prompt cache stays warm. Every definition has
  `eager_input_streaming: true`. Every input is validated with the Zod schema below before anything runs.
- Every input has an optional `branch`: a branch name (`"Ikeja"`) or `"all"`. Absent means the working branch.
- Dates are `YYYY-MM-DD` and must be real calendar days (`2026-11-31` fails Zod). A period needs `from ≤ to`, `from ≥ 2026-11-01` (the first day of records) and
  `to ≤ today`. Otherwise the tool returns
  `{ "refusal": "The records cover 2026-11-01 to <today>. Ask about a day in that range." }`.
- Order of checks: Zod → branch (`resolveScope`, feature 01) → permission (`domain/permissions.md`) → records range
  → service. An unknown tool name returns `is_error` `Unknown tool <name>.` and runs nothing.
- A Zod failure returns `is_error: true` with the text `Invalid input: ` + the issues joined with `; `, each as
  `<path>: <message>` (for example `Invalid input: from: Invalid date`).
- Every amount is `Money = { kobo: number; naira: string }`, made by the one formatter in `src/lib/money.ts`:
  `₦` + whole naira with commas, plus `.` and two digits only when the kobo part is not zero (`₦1,248,500`,
  `₦12.50`, negative `-₦12,000`).
- Every successful result has `report` (the label below) and `covers`:
  - a period: `"<scope label>, <from>"` when `from = to`, else `"<scope label>, <from> to <to>"`;
  - a position: `"<scope label>, end of <today>"`; stock: `"<scope label>, now"`.
  The scope label is the branch name, `All branches (Ikeja and Lekki)`, or for a one-branch business its name.
- A refused or invalid call still emits the browser `tool` event; a refusal also emits a `refusal` event.
- An unknown tool name sends no `tool` browser event (it has no label).
- Each half of `compare_expenses` (`current`, `previous`) is a full expenses result with its own `covers`.
- Results are JSON strings in the `tool_result` content. No free text enters a result except the model's own input echoed back, trimmed (`notFound`, a refused branch
  name).

## The tools

| Tool | Report label | Permission | Service |
|---|---|---|---|
| `get_sales_summary` | Sales report | `reports.sales` | `services/sales.ts` |
| `get_profit_and_loss` | Profit and loss report | `reports.profit` | `services/profit.ts` |
| `get_money_position` | Money report | `reports.money` | `services/money.ts` + `services/suppliers.ts` |
| `get_customer_balances` | Customer balances report | `reports.customers` | `services/customers.ts` |
| `get_stock_levels` | Stock report | `reports.stock` | `services/stock.ts` |
| `get_expenses` | Expenses report | `reports.expenses` | `services/expenses.ts` |
| `compare_expenses` | Expenses report | `reports.expenses` | `services/expenses.ts` |
| `prepare_stock_in` (milestone 2) | Stock-in draft | `drafts.stock_in` | `server/drafts.ts` |

### Definitions, verbatim

```ts
import type Anthropic from "@anthropic-ai/sdk";

const branch = { type: "string", description: 'A branch name, or "all" for all of the person\'s branches. Leave out to use their working branch.' };
const day = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };

// Typed as the SDK's tool type (not `as const`, whose readonly arrays the SDK does not accept).
export const TOOLS: Anthropic.Beta.BetaTool[] = [
  { name: "get_sales_summary", eager_input_streaming: true,
    description: "Sales for a period: number of sales, gross sales, voided sales (counted only), returns, net sales and the part sold on credit. Use for any question about selling, sales or takings. Net sales is what was sold. With several branches it also gives each branch's figures.",
    input_schema: { type: "object", properties: { branch, from: { ...day, description: "First day, inclusive." }, to: { ...day, description: "Last day, inclusive." } }, required: ["from", "to"], additionalProperties: false } },
  { name: "get_profit_and_loss", eager_input_streaming: true,
    description: "Profit and loss for a period: net sales, cost of goods sold, gross profit, stock written off, expenses and net profit.",
    input_schema: { type: "object", properties: { branch, from: day, to: day }, required: ["from", "to"], additionalProperties: false } },
  { name: "get_money_position", eager_input_streaming: true,
    description: "Money held at the end of today: cash in the till, money at the bank, the total, each account, and what the business owes its suppliers.",
    input_schema: { type: "object", properties: { branch }, additionalProperties: false } },
  { name: "get_customer_balances", eager_input_streaming: true,
    description: "Customers who owe the business money at the end of today, largest first, with each one's credit limit and the total owed. A credit limit applies at each branch separately, so across all branches a balance can be above it without the customer being over their limit.",
    input_schema: { type: "object", properties: { branch }, additionalProperties: false } },
  { name: "get_stock_levels", eager_input_streaming: true,
    description: "Stock on hand now: quantity of each product in its unit, its reorder level, where it is low, and value at cost. Give product to ask about one product (words like \"milk\" or \"50kg rice\").",
    input_schema: { type: "object", properties: { branch, product: { type: "string" } }, additionalProperties: false } },
  { name: "get_expenses", eager_input_streaming: true,
    description: "Expenses for a period: the total and the total for each category.",
    input_schema: { type: "object", properties: { branch, from: day, to: day }, required: ["from", "to"], additionalProperties: false } },
  { name: "compare_expenses", eager_input_streaming: true,
    description: "Compares expenses in two periods: each period's total and categories, and the difference (current minus previous; negative means less was spent).",
    input_schema: { type: "object", properties: { branch,
      current: { type: "object", properties: { from: day, to: day }, required: ["from", "to"], additionalProperties: false },
      previous: { type: "object", properties: { from: day, to: day }, required: ["from", "to"], additionalProperties: false } },
      required: ["current", "previous"], additionalProperties: false } },
];
export type ToolName = "get_sales_summary" | "get_profit_and_loss" | "get_money_position" | "get_customer_balances"
  | "get_stock_levels" | "get_expenses" | "compare_expenses" | "prepare_stock_in";

// milestone 2 only: appended last, so milestone 1's cache prefix is unchanged
export const PREPARE_STOCK_IN: Anthropic.Beta.BetaTool = { name: "prepare_stock_in", eager_input_streaming: true,
  description: "Prepares a stock-in draft: goods received into one branch from a supplier. It changes nothing; the person must press Confirm. Quantities are in each product's unit (\"20 cartons of milk\" is quantity 20). Leave supplier out to use the product's usual supplier at that branch.",
  input_schema: { type: "object", properties: { branch,
    items: { type: "array", minItems: 1, maxItems: 10, items: { type: "object", properties: { product: { type: "string" }, quantity: { type: "integer", minimum: 1, maximum: 10000 } }, required: ["product", "quantity"], additionalProperties: false } },
    supplier: { type: "string" } }, required: ["items"], additionalProperties: false } };
```

Zod mirrors each schema (`z.object({...}).strict()`). A date is one `z.string().refine(isRealDay, "Invalid date")`
that checks the `YYYY-MM-DD` form and the calendar together, so one bad date gives one message. Root-level issues
(an unknown property) read `Invalid input: Unrecognized key(s) in object: 'shop'`. `from > to` returns
`{ "refusal": "The first day must be on or before the last day." }` before the records-range check.
`prepare_stock_in` needs one branch: `"all"` returns
`{ "refusal": "Stock is added to one branch at a time. Say which branch." }` (only for a person with several).

### Result shapes

```ts
type Base = { report: string; covers: string };
type SalesFigures = { salesCount: number; grossSales: Money; voidedCount: number; returnsCount: number;
  returnsValue: Money; netSales: Money; paidAtSale: Money; onAccount: Money };
type SalesResult = Base & SalesFigures & { perBranch?: ({ branch: string } & SalesFigures)[] };
type ProfitResult = Base & { netSales: Money; costOfGoodsSold: Money; grossProfit: Money; stockWrittenOff: Money;
  expenses: Money; netProfit: Money; perBranch?: ({ branch: string; netSales: Money; grossProfit: Money; netProfit: Money })[] };
type MoneyResult = Base & { cashInTill: Money; cashAtBank: Money; total: Money;
  accounts: { name: string; kind: "till" | "bank"; balance: Money }[];
  owedToSuppliers: { total: Money; suppliers: { name: string; balance: Money }[] } };
type CustomersResult = Base & { customersOwing: number; totalOwed: Money;
  customers: { name: string; balance: Money; creditLimit: Money }[] };
type StockRow = { name: string; unit: string; quantity: number; reorderLevel: number; low: boolean;
  lowAt: string[]; valueAtCost: Money; byBranch?: { branch: string; quantity: number }[] };
type StockResult = Base & { unitsInStock: number; valueAtCost: Money; lowCount: number; products: StockRow[] };
type ExpensesResult = Base & { total: Money; byCategory: { category: string; total: Money }[] };
type ComparisonResult = Base & { current: ExpensesResult; previous: ExpensesResult; difference: Money };
```

- `perBranch` / `byBranch` only when the scope has more than one branch; branches in the seed's order.
- `customers` and `suppliers` are sorted by amount, largest first, then name. `byCategory` largest first.
- `get_stock_levels` with `product`: match it by `domain/inventory.md` (no words left after dropping, as in "the
  cartons", is not found). `notFound` is the trimmed query as typed. One match: `products` holds that one row and
  the totals (`unitsInStock`, `valueAtCost`, `lowCount` 0 or 1) are for that row. Several: `{ "report": "Stock report", "covers": ..., "candidates": ["Rice 50kg", ...],
  "question": "Which one do you mean?" }`. None: `{ "report": "Stock report", "covers": ..., "notFound": "<words>",
  "categories": [...] }`. Without `product`, `lowCount` counts products low at any branch of the scope (a product low at two
  branches counts once). The candidates and notFound shapes have no totals.
- `compare_expenses` `covers` is `"<scope label>, <current from> to <current to> compared with <previous from> to
  <previous to>"`.

## Acceptance

- `tests/tools.test.ts`, run through the same `runTool(person, workingIn, name, input, today = demoToday())` the loop uses:
  - Chiamaka: `get_profit_and_loss` → refusal `You do not have permission to see the Profit and loss report. Ask the owner to give you access.`; `get_sales_summary { branch: "Lekki" }` → `You can only see Ikeja. Lekki is not one of them.`
  - Tunde: `get_sales_summary { branch: "all" }` → his one branch, Lekki (he has only one).
  - Adaeze: `get_sales_summary { branch: "Yaba" }` → `You can only see Ikeja and Lekki. Yaba is not one of them.`
  - Bola: every tool reads only `biz_bola`; `covers` starts `Bola Stores`.
  - Invalid inputs (`from: "yesterday"`, `from: "2026-11-31"`, an unknown property) fail Zod and run no service.
    Milestone 1 has no `prepare_stock_in`: calling it returns `Unknown tool prepare_stock_in.` (milestone 2 adds
    `quantity: 0` failing Zod).
  - `from: "2026-10-01"` → the records-range refusal.
  - `get_stock_levels { product: "rice" }` for Adaeze → one row, Rice 50kg (Bola's rice is another business).
- Every figure in every result equals `specs/expected-answers.json` (via `tests/services.test.ts`).
