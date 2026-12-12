// Applies db/schema.sql and loads a seed (decision 0009). Used by tools/load-seed.ts and by tests.
import { type Db, type Statement, schemaStatements } from "./db";
import type { Seed } from "./types";

type Rows = Record<string, unknown>[];
type Table = { name: string; columns: Record<string, string>; rows: Rows; conflict: string };

const withIndex = (rows: Rows) => rows.map((r, i) => ({ ...r, i }));

/** Every table's rows from the seed, in load order (parents first), each row keyed by column name. */
function tables(seed: Seed): Table[] {
  const lines = <T>(parents: { id: string; businessId: string }[], key: string, pick: (p: never) => T[]) =>
    parents.flatMap((p) => pick(p as never).map((l, n) => ({ [key]: p.id, line_no: n + 1, business_id: p.businessId, ...l })));
  const T = (name: string, conflict: string, columns: Record<string, string>, rows: Rows): Table => ({ name, columns, rows, conflict });
  const branchOf = new Map(seed.branches.map((b) => [b.id, b.businessId]));
  const accountBusiness = new Map(seed.accounts.map((a) => [a.id, a.businessId]));
  return [
    T("meta", "key", { key: "text", value: "text" }, [
      { key: "demoToday", value: seed.meta.demoToday },
      { key: "periodStart", value: seed.meta.periodStart },
      { key: "openingDate", value: seed.opening.date },
    ]),
    T("businesses", "id", { id: "text", slug: "text", name: "text" }, seed.businesses),
    T("branches", "id", { id: "text", business_id: "text", name: "text", code: "text" },
      seed.branches.map((b) => ({ id: b.id, business_id: b.businessId, name: b.name, code: b.code }))),
    T("users", "id", { id: "text", business_id: "text", name: "text", email: "text", role: "text" },
      seed.users.map((u) => ({ id: u.id, business_id: u.businessId, name: u.name, email: u.email, role: u.role }))),
    T("user_branches", "user_id, branch_id", { user_id: "text", branch_id: "text", business_id: "text" },
      seed.users.flatMap((u) => u.branchIds.map((b) => ({ user_id: u.id, branch_id: b, business_id: u.businessId })))),
    T("accounts", "id", { id: "text", business_id: "text", branch_id: "text", kind: "text", name: "text" },
      seed.accounts.map((a) => ({ id: a.id, business_id: a.businessId, branch_id: a.branchId, kind: a.kind, name: a.name }))),
    T("products", "id", { id: "text", business_id: "text", name: "text", category: "text", unit: "text", unit_price: "bigint", unit_cost: "bigint", reorder_level: "integer" },
      seed.products.map((p) => ({ id: p.id, business_id: p.businessId, name: p.name, category: p.category, unit: p.unit, unit_price: p.unitPrice, unit_cost: p.unitCost, reorder_level: p.reorderLevel }))),
    T("customers", "id", { id: "text", business_id: "text", name: "text", phone: "text", credit_limit: "bigint" },
      seed.customers.map((c) => ({ id: c.id, business_id: c.businessId, name: c.name, phone: c.phone, credit_limit: c.creditLimit }))),
    T("suppliers", "id", { id: "text", business_id: "text", name: "text" },
      seed.suppliers.map((s) => ({ id: s.id, business_id: s.businessId, name: s.name }))),
    T("opening_stock", "branch_id, product_id", { business_id: "text", branch_id: "text", product_id: "text", quantity: "integer" },
      seed.opening.stock.map((s) => ({ business_id: branchOf.get(s.branchId), branch_id: s.branchId, product_id: s.productId, quantity: s.quantity }))),
    T("opening_money", "account_id", { business_id: "text", account_id: "text", amount: "bigint" },
      seed.opening.money.map((m) => ({ business_id: accountBusiness.get(m.accountId), account_id: m.accountId, amount: m.amount }))),
    T("opening_customer_balances", "branch_id, customer_id", { business_id: "text", branch_id: "text", customer_id: "text", amount: "bigint" },
      seed.opening.customerBalances.map((c) => ({ business_id: branchOf.get(c.branchId), branch_id: c.branchId, customer_id: c.customerId, amount: c.amount }))),
    T("opening_supplier_balances", "branch_id, supplier_id", { business_id: "text", branch_id: "text", supplier_id: "text", amount: "bigint" },
      seed.opening.supplierBalances.map((s) => ({ business_id: branchOf.get(s.branchId), branch_id: s.branchId, supplier_id: s.supplierId, amount: s.amount }))),
    T("sales", "id", { id: "text", number: "text", business_id: "text", branch_id: "text", at: "timestamptz", customer_id: "text", cashier_id: "text", status: "text", voided_at: "timestamptz", void_reason: "text" },
      seed.sales.map((s) => ({ id: s.id, number: s.number, business_id: s.businessId, branch_id: s.branchId, at: s.at, customer_id: s.customerId, cashier_id: s.cashierId, status: s.status, voided_at: s.voidedAt ?? null, void_reason: s.voidReason ?? null }))),
    T("sale_lines", "sale_id, line_no", { sale_id: "text", line_no: "integer", business_id: "text", product_id: "text", quantity: "integer", unit_price: "bigint" },
      lines(seed.sales, "sale_id", (s: Seed["sales"][number]) => s.lines.map((l) => ({ product_id: l.productId, quantity: l.quantity, unit_price: l.unitPrice })))),
    T("sale_payments", "sale_id, line_no", { sale_id: "text", line_no: "integer", business_id: "text", method: "text", account_id: "text", amount: "bigint" },
      lines(seed.sales, "sale_id", (s: Seed["sales"][number]) => s.payments.map((p) => ({ method: p.method, account_id: p.accountId, amount: p.amount })))),
    T("returns", "id", { id: "text", business_id: "text", sale_id: "text", branch_id: "text", at: "timestamptz", refund_method: "text", refund_account_id: "text", refund_amount: "bigint", reason: "text" },
      seed.returns.map((r) => ({ id: r.id, business_id: r.businessId, sale_id: r.saleId, branch_id: r.branchId, at: r.at, refund_method: r.refund.method, refund_account_id: r.refund.accountId, refund_amount: r.refund.amount, reason: r.reason }))),
    T("return_lines", "return_id, line_no", { return_id: "text", line_no: "integer", business_id: "text", product_id: "text", quantity: "integer" },
      lines(seed.returns, "return_id", (r: Seed["returns"][number]) => r.lines.map((l) => ({ product_id: l.productId, quantity: l.quantity })))),
    T("customer_payments", "id", { id: "text", business_id: "text", branch_id: "text", customer_id: "text", at: "timestamptz", account_id: "text", amount: "bigint" },
      seed.customerPayments.map((c) => ({ id: c.id, business_id: c.businessId, branch_id: c.branchId, customer_id: c.customerId, at: c.at, account_id: c.accountId, amount: c.amount }))),
    T("purchases", "id", { id: "text", business_id: "text", branch_id: "text", supplier_id: "text", at: "timestamptz", payment_account_id: "text", payment_amount: "bigint" },
      seed.purchases.map((p) => ({ id: p.id, business_id: p.businessId, branch_id: p.branchId, supplier_id: p.supplierId, at: p.at, payment_account_id: p.payment?.accountId ?? null, payment_amount: p.payment?.amount ?? null }))),
    T("purchase_lines", "purchase_id, line_no", { purchase_id: "text", line_no: "integer", business_id: "text", product_id: "text", quantity: "integer", unit_cost: "bigint" },
      lines(seed.purchases, "purchase_id", (p: Seed["purchases"][number]) => p.lines.map((l) => ({ product_id: l.productId, quantity: l.quantity, unit_cost: l.unitCost })))),
    T("supplier_payments", "id", { id: "text", business_id: "text", branch_id: "text", supplier_id: "text", at: "timestamptz", account_id: "text", amount: "bigint" },
      seed.supplierPayments.map((s) => ({ id: s.id, business_id: s.businessId, branch_id: s.branchId, supplier_id: s.supplierId, at: s.at, account_id: s.accountId, amount: s.amount }))),
    T("expenses", "id", { id: "text", business_id: "text", branch_id: "text", at: "timestamptz", category: "text", description: "text", account_id: "text", amount: "bigint" },
      seed.expenses.map((e) => ({ id: e.id, business_id: e.businessId, branch_id: e.branchId, at: e.at, category: e.category, description: e.description, account_id: e.accountId, amount: e.amount }))),
    T("transfers", "id", { id: "text", business_id: "text", branch_id: "text", at: "timestamptz", from_account_id: "text", to_account_id: "text", amount: "bigint", note: "text" },
      seed.transfers.map((t) => ({ id: t.id, business_id: t.businessId, branch_id: t.branchId, at: t.at, from_account_id: t.fromAccountId, to_account_id: t.toAccountId, amount: t.amount, note: t.note }))),
    T("stock_adjustments", "id", { id: "text", business_id: "text", branch_id: "text", at: "timestamptz", product_id: "text", quantity: "integer", reason: "text" },
      seed.stockAdjustments.map((a) => ({ id: a.id, business_id: a.businessId, branch_id: a.branchId, at: a.at, product_id: a.productId, quantity: a.quantity, reason: a.reason }))),
  ];
}

/** One INSERT per table from a JSON parameter, in seed order; a row already there is left as it is. */
function insert(t: Table): Statement {
  const cols = Object.keys(t.columns);
  const defs = [...Object.entries(t.columns).map(([c, type]) => `${c} ${type}`), "i integer"].join(", ");
  return {
    text: `INSERT INTO ${t.name} (${cols.join(", ")}) SELECT ${cols.join(", ")} FROM jsonb_to_recordset($1::jsonb) AS x(${defs}) ORDER BY i ON CONFLICT (${t.conflict}) DO NOTHING`,
    params: [JSON.stringify(withIndex(t.rows))],
  };
}

export type LoadReport = { table: string; expected: number; found: number }[];

/**
 * Apply the schema and load the seed, all in one transaction, then check every row of the seed is there.
 * Running it twice changes nothing.
 */
export async function loadSeed(database: Db, seed: Seed): Promise<LoadReport> {
  const all = tables(seed);
  await database.transaction(schemaStatements());
  await database.transaction(all.map(insert));
  const report: LoadReport = [];
  for (const t of all) {
    // Count the seed's own rows by key: later rows (confirmed drafts) do not make a reload look wrong.
    const keys = t.conflict.split(", ");
    const defs = keys.map((k) => `${k} ${t.columns[k]}`).join(", ");
    const [{ n }] = await database.query<{ n: number | string }>(
      `SELECT count(*) AS n FROM ${t.name} JOIN jsonb_to_recordset($1::jsonb) AS k(${defs}) USING (${keys.join(", ")})`,
      [JSON.stringify(t.rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k]]))))],
    );
    report.push({ table: t.name, expected: t.rows.length, found: Number(n) });
  }
  const wrong = report.filter((r) => r.found !== r.expected);
  if (wrong.length) {
    throw new Error(`The database does not match data/seed.json: ${wrong.map((w) => `${w.table} has ${w.found} rows, expected ${w.expected}`).join("; ")}.`);
  }
  return report;
}
