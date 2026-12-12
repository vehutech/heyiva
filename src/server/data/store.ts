import "server-only";
import { db } from "./db";
import type { Branch, Business, Facts, Id, User } from "./types";

// Reads facts from Postgres (decision 0009). Facts only: services compute every figure from them on each call.
// Nothing is cached, so a confirmed draft counts from the next question on.

// Lagos has no daylight saving: every time is written back exactly as it was stored, +01:00.
const at = (column: string) => `to_char(${column} AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD"T"HH24:MI:SS"+01:00"')`;
const list = (object: string, from: string, order = "seq") =>
  `COALESCE((SELECT jsonb_agg(${object} ORDER BY ${order}) FROM ${from}), '[]'::jsonb)`;

// One business's facts, shaped as Facts, in one round trip. $1 is the business id.
const FACTS_SQL = `
SELECT jsonb_build_object(
  'business', (SELECT jsonb_build_object('id', id, 'slug', slug, 'name', name) FROM businesses WHERE id = $1),
  'branches', ${list("jsonb_build_object('id', id, 'businessId', business_id, 'name', name, 'code', code)", "branches WHERE business_id = $1")},
  'users', ${list(`jsonb_build_object('id', u.id, 'businessId', u.business_id, 'name', u.name, 'email', u.email, 'role', u.role,
      'branchIds', COALESCE((SELECT jsonb_agg(ub.branch_id ORDER BY ub.seq) FROM user_branches ub WHERE ub.user_id = u.id), '[]'::jsonb))`,
      "users u WHERE u.business_id = $1", "u.seq")},
  'accounts', ${list("jsonb_build_object('id', id, 'businessId', business_id, 'branchId', branch_id, 'kind', kind, 'name', name)", "accounts WHERE business_id = $1")},
  'products', ${list(`jsonb_build_object('id', id, 'businessId', business_id, 'name', name, 'category', category, 'unit', unit,
      'unitPrice', unit_price, 'unitCost', unit_cost, 'reorderLevel', reorder_level)`, "products WHERE business_id = $1")},
  'customers', ${list("jsonb_build_object('id', id, 'businessId', business_id, 'name', name, 'phone', phone, 'creditLimit', credit_limit)", "customers WHERE business_id = $1")},
  'suppliers', ${list("jsonb_build_object('id', id, 'businessId', business_id, 'name', name)", "suppliers WHERE business_id = $1")},
  'opening', jsonb_build_object(
    'date', (SELECT value FROM meta WHERE key = 'openingDate'),
    'stock', ${list("jsonb_build_object('branchId', branch_id, 'productId', product_id, 'quantity', quantity)", "opening_stock WHERE business_id = $1")},
    'money', ${list("jsonb_build_object('accountId', account_id, 'amount', amount)", "opening_money WHERE business_id = $1")},
    'customerBalances', ${list("jsonb_build_object('branchId', branch_id, 'customerId', customer_id, 'amount', amount)", "opening_customer_balances WHERE business_id = $1")},
    'supplierBalances', ${list("jsonb_build_object('branchId', branch_id, 'supplierId', supplier_id, 'amount', amount)", "opening_supplier_balances WHERE business_id = $1")}
  ),
  'sales', ${list(`jsonb_build_object('id', s.id, 'number', s.number, 'businessId', s.business_id, 'branchId', s.branch_id, 'at', ${at("s.at")},
      'customerId', s.customer_id, 'cashierId', s.cashier_id,
      'lines', ${list("jsonb_build_object('productId', product_id, 'quantity', quantity, 'unitPrice', unit_price)", "sale_lines WHERE sale_id = s.id", "line_no")},
      'payments', ${list("jsonb_build_object('method', method, 'accountId', account_id, 'amount', amount)", "sale_payments WHERE sale_id = s.id", "line_no")},
      'status', s.status)
    || CASE WHEN s.voided_at IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('voidedAt', ${at("s.voided_at")}, 'voidReason', s.void_reason) END`,
    "sales s WHERE s.business_id = $1", "s.seq")},
  'returns', ${list(`jsonb_build_object('id', r.id, 'businessId', r.business_id, 'saleId', r.sale_id, 'branchId', r.branch_id, 'at', ${at("r.at")},
      'lines', ${list("jsonb_build_object('productId', product_id, 'quantity', quantity)", "return_lines WHERE return_id = r.id", "line_no")},
      'refund', jsonb_build_object('method', r.refund_method, 'accountId', r.refund_account_id, 'amount', r.refund_amount), 'reason', r.reason)`,
    "returns r WHERE r.business_id = $1", "r.seq")},
  'customerPayments', ${list(`jsonb_build_object('id', id, 'businessId', business_id, 'branchId', branch_id, 'customerId', customer_id,
      'at', ${at("at")}, 'accountId', account_id, 'amount', amount)`, "customer_payments WHERE business_id = $1")},
  'purchases', ${list(`jsonb_build_object('id', p.id, 'businessId', p.business_id, 'branchId', p.branch_id, 'supplierId', p.supplier_id, 'at', ${at("p.at")},
      'lines', ${list("jsonb_build_object('productId', product_id, 'quantity', quantity, 'unitCost', unit_cost)", "purchase_lines WHERE purchase_id = p.id", "line_no")},
      'payment', CASE WHEN p.payment_account_id IS NULL THEN NULL ELSE jsonb_build_object('accountId', p.payment_account_id, 'amount', p.payment_amount) END)`,
    "purchases p WHERE p.business_id = $1", "p.seq")},
  'supplierPayments', ${list(`jsonb_build_object('id', id, 'businessId', business_id, 'branchId', branch_id, 'supplierId', supplier_id,
      'at', ${at("at")}, 'accountId', account_id, 'amount', amount)`, "supplier_payments WHERE business_id = $1")},
  'expenses', ${list(`jsonb_build_object('id', id, 'businessId', business_id, 'branchId', branch_id, 'at', ${at("at")},
      'category', category, 'description', description, 'accountId', account_id, 'amount', amount)`, "expenses WHERE business_id = $1")},
  'transfers', ${list(`jsonb_build_object('id', id, 'businessId', business_id, 'branchId', branch_id, 'at', ${at("at")},
      'fromAccountId', from_account_id, 'toAccountId', to_account_id, 'amount', amount, 'note', note)`, "transfers WHERE business_id = $1")},
  'stockAdjustments', ${list(`jsonb_build_object('id', id, 'businessId', business_id, 'branchId', branch_id, 'at', ${at("at")},
      'productId', product_id, 'quantity', quantity, 'reason', reason)`, "stock_adjustments WHERE business_id = $1")}
) AS facts`;

/** The facts of one business. The id must come from the session, never from a question or the model. */
export async function factsFor(businessId: Id): Promise<Facts> {
  const [row] = await (await db()).query<{ facts: Facts }>(FACTS_SQL, [businessId]);
  if (!row?.facts.business) throw new Error(`No business with id "${businessId}" in the records. Sign in again.`);
  return row.facts;
}

export type Directory = { businesses: Business[]; branches: Branch[]; users: User[] };

/** Every business, branch and user (no facts): for the sign-in page, the session and the scripted model. */
export async function directory(): Promise<Directory> {
  const [row] = await (await db()).query<{ directory: Directory }>(`
SELECT jsonb_build_object(
  'businesses', ${list("jsonb_build_object('id', id, 'slug', slug, 'name', name)", "businesses")},
  'branches', ${list("jsonb_build_object('id', id, 'businessId', business_id, 'name', name, 'code', code)", "branches")},
  'users', ${list(`jsonb_build_object('id', u.id, 'businessId', u.business_id, 'name', u.name, 'email', u.email, 'role', u.role,
      'branchIds', COALESCE((SELECT jsonb_agg(ub.branch_id ORDER BY ub.seq) FROM user_branches ub WHERE ub.user_id = u.id), '[]'::jsonb))`,
    "users u", "u.seq")}
) AS directory`);
  return row.directory;
}
