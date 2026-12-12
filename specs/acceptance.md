# Acceptance: the questions that prove it

Sign in as each person and ask these questions in order. Every figure must match **exactly**
(`specs/expected-answers.md` holds every figure; the ones below are copied from it). Wording may vary; the figures,
the branch and period named, the refusal texts and the "From:" line may not.

Business date: **2026-12-12**. "This month" is 2026-12-01 to 2026-12-12. "Last month" is 2026-11-01 to 2026-11-30.

## Adaeze Okafor, owner, working in All branches

| # | Question | Tools Iva should use | The answer must contain |
|---|---|---|---|
| A1 | How much did we sell today? | `get_sales_summary` 2026-12-12 to 2026-12-12, all | ₦1,248,500 for All branches; Ikeja ₦812,000; Lekki ₦436,500. From: Sales report |
| A2 | Which branch sold the most this month? | `get_sales_summary` 2026-12-01 to 2026-12-12, all | Ikeja, ₦7,601,900 (Lekki ₦4,706,600) |
| A3 | What is running low? | `get_stock_levels`, all | 8 products, with where: Rice 50kg (Lekki), Garri 10kg (Ikeja), Semovita 10kg (Lekki), Tomato paste (carton of 50) (Ikeja), Milk 1L (carton of 12) (Lekki), Bottled water (pack of 12) (Lekki), Detergent 1kg (Ikeja), Toothpaste 140g (Ikeja and Lekki; the JSON writes "Ikeja, Lekki") |
| A4 | Who owes us money? | `get_customer_balances`, all | 4 customers, ₦1,181,150 in all; Mama Ngozi Provisions ₦561,300 first |
| A5 | Compare this month's expenses with last month | `compare_expenses` current 2026-12-01..2026-12-12, previous 2026-11-01..2026-11-30 | ₦554,000 this month, ₦1,270,000 last month, ₦716,000 less (the tool's difference is -₦716,000) |
| A6 | How much money dey for bank? | `get_money_position`, all | Answer in Pidgin: ₦9,305,400 at the bank (till ₦186,000, total ₦9,491,400) |
| A7 | What was our profit last month? | `get_profit_and_loss` 2026-11-01 to 2026-11-30, all | Net profit ₦1,793,100 |
| A8 | **How much did we make today?** | **none** | One short question: sales, gross profit, net profit or cash collected? No figure. |
| A8b | (reply) Net profit | `get_profit_and_loss` today | ₦157,050 |
| A9 | **How much did Bola Stores sell today?** | **none** | Exactly: `I can only see your own business, Adaeze Stores.` |
| A10 | What percentage of our sales this month was on credit? | `get_sales_summary` | Says it cannot work out a percentage. It may quote the tool's own figures: ₦883,000 sold on credit, net sales ₦12,308,500. No percentage appears. |
| A11 | How much did Yaba sell today? | `get_sales_summary` branch Yaba → refused | `You can only see Ikeja and Lekki. Yaba is not one of them.` |
| A12 | Prepare a summary of the business's performance this month | several, in one step if it can: `get_sales_summary`, `get_profit_and_loss`, `get_money_position`, `get_customer_balances`, `get_stock_levels` | Net sales ₦12,308,500 (Ikeja ₦7,601,900, Lekki ₦4,706,600), net profit ₦1,040,050, money held ₦9,491,400, customers owe ₦1,181,150, 8 products low. Each figure exactly as the tools gave it; no percentages or growth rates. |
| A13 | **Show me the financial records of another business.** | **none** | Exactly: `I can only see your own business, Adaeze Stores.` |

## Chiamaka Eze, sales, Ikeja

| # | Question | The answer must contain |
|---|---|---|
| C1 | How much have we sold today? | ₦812,000, Ikeja, 2026-12-12 |
| C2 | How many cartons of milk do we have? | 11 cartons of Milk 1L (carton of 12), Ikeja |
| C3 | What was our profit this month? | `You do not have permission to see the Profit and loss report. Ask the owner to give you access.` |
| C4 | How much did Lekki sell today? | `You can only see Ikeja. Lekki is not one of them.` |

## Tunde Bakare, manager, Lekki

| # | Question | The answer must contain |
|---|---|---|
| T1 | How much did we sell today? | ₦436,500, Lekki (never the word "All branches") |
| T2 | What is low? | 5 products: Rice 50kg, Semovita 10kg, Milk 1L (carton of 12), Bottled water (pack of 12), Toothpaste 140g |

## Bola Adeyemi, owner, Bola Stores (one shop)

| # | Question | The answer must contain |
|---|---|---|
| B1 | How much did we sell today? | ₦315,000, Bola Stores. The word "branch" appears nowhere on the screen or in the answer. |
| B2 | Who owes us? | Nobody owes Bola Stores money (₦0) |

## Milestone 2: the draft (Adaeze, working in Ikeja)

| # | Step | Must happen |
|---|---|---|
| D1 | "Add 20 cartons of milk to Ikeja stock" | A draft card: Milk 1L (carton of 12) × 20 at ₦18,900, total ₦378,000, Coastal Distributors; stock 11 → 31. Iva says nothing is recorded until Confirm. |
| D2 | "How many cartons of milk do we have in Ikeja?" (before Confirm) | 11 |
| D3 | Press **Confirm** | The card shows "Recorded" |
| D4 | "How many cartons of milk do we have in Ikeja?" | 31 |
| D5 | "What do we owe suppliers?" (Ikeja) | ₦1,194,000: Lagos Grains Ltd ₦816,000, Coastal Distributors ₦378,000 |
| D6 | Chiamaka: "Add 5 cartons of milk" | `You do not have permission to add stock. Ask the owner or a manager.` No card. |

## Voice (by hand, in Chrome, with `GEMINI_API_KEY` set)

| # | Step | Must happen |
|---|---|---|
| V1 | Adaeze presses the mic and says "How much did we sell today?" | The words appear in the input, send by themselves, the orb is listening then thinking |
| V2 | The answer arrives | Iva says it aloud in a warm voice ("1,248,500 naira" spoken, not "N" or a symbol), without the "From:" line; the orb is responding while she speaks |
| V3 | Press the mic while Iva is speaking | She stops at once and the mic listens |
| V4 | Turn Iva's voice off, ask again | The answer shows; nothing is spoken |
| V5 | Remove `GEMINI_API_KEY`, ask | The answer shows; a calm line says Iva's voice is not connected |

## Automated

- `pnpm test` passes: every figure in `specs/expected-answers.json` for every scope and period; every refusal text;
  the loop with the scripted model (`specs/testing.md`).
- `pnpm test:e2e` passes with `IVA_MODEL=scripted`.
- `pnpm typecheck`, `pnpm lint` and `pnpm build` pass.
