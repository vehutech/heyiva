-- Hey Iva records (decision 0009). Additive and idempotent: safe to run twice and safe to run early.
-- Money is bigint kobo. Times are timestamptz (all written in Africa/Lagos, +01:00).
-- Every fact carries business_id, and composite foreign keys keep every reference inside that business
-- (domain/ontology.md rule 1). seq keeps rows in the order they were loaded ("the seed's order").

CREATE TABLE IF NOT EXISTS meta (
  key text PRIMARY KEY,
  value text NOT NULL
);

CREATE TABLE IF NOT EXISTS businesses (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL REFERENCES businesses (id),
  name text NOT NULL,
  code text NOT NULL,
  UNIQUE (id, business_id),
  UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS users (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL REFERENCES businesses (id),
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'sales')),
  UNIQUE (id, business_id)
);

CREATE TABLE IF NOT EXISTS user_branches (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  user_id text NOT NULL,
  branch_id text NOT NULL,
  business_id text NOT NULL,
  PRIMARY KEY (user_id, branch_id),
  FOREIGN KEY (user_id, business_id) REFERENCES users (id, business_id),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id)
);

CREATE TABLE IF NOT EXISTS accounts (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('till', 'bank')),
  name text NOT NULL,
  UNIQUE (id, business_id),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id)
);

CREATE TABLE IF NOT EXISTS products (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL REFERENCES businesses (id),
  name text NOT NULL,
  category text NOT NULL,
  unit text NOT NULL,
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  unit_cost bigint NOT NULL CHECK (unit_cost >= 0),
  reorder_level integer NOT NULL CHECK (reorder_level >= 0),
  UNIQUE (id, business_id)
);

CREATE TABLE IF NOT EXISTS customers (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL REFERENCES businesses (id),
  name text NOT NULL,
  phone text NOT NULL,
  credit_limit bigint NOT NULL CHECK (credit_limit >= 0),
  UNIQUE (id, business_id)
);

CREATE TABLE IF NOT EXISTS suppliers (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL REFERENCES businesses (id),
  name text NOT NULL,
  UNIQUE (id, business_id)
);

-- The opening position on the first day of records.
CREATE TABLE IF NOT EXISTS opening_stock (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  product_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (branch_id, product_id),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (product_id, business_id) REFERENCES products (id, business_id)
);

CREATE TABLE IF NOT EXISTS opening_money (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  business_id text NOT NULL,
  account_id text PRIMARY KEY,
  amount bigint NOT NULL,
  FOREIGN KEY (account_id, business_id) REFERENCES accounts (id, business_id)
);

CREATE TABLE IF NOT EXISTS opening_customer_balances (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  customer_id text NOT NULL,
  amount bigint NOT NULL,
  PRIMARY KEY (branch_id, customer_id),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (customer_id, business_id) REFERENCES customers (id, business_id)
);

CREATE TABLE IF NOT EXISTS opening_supplier_balances (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  supplier_id text NOT NULL,
  amount bigint NOT NULL,
  PRIMARY KEY (branch_id, supplier_id),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (supplier_id, business_id) REFERENCES suppliers (id, business_id)
);

-- Facts.
CREATE TABLE IF NOT EXISTS sales (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  number text NOT NULL,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  at timestamptz NOT NULL,
  customer_id text,
  cashier_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('completed', 'voided')),
  voided_at timestamptz,
  void_reason text,
  UNIQUE (id, business_id),
  UNIQUE (business_id, number),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (customer_id, business_id) REFERENCES customers (id, business_id),
  FOREIGN KEY (cashier_id, business_id) REFERENCES users (id, business_id),
  CHECK ((status = 'voided') = (voided_at IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS sale_lines (
  sale_id text NOT NULL,
  line_no integer NOT NULL,
  business_id text NOT NULL,
  product_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price bigint NOT NULL CHECK (unit_price >= 0),
  PRIMARY KEY (sale_id, line_no),
  FOREIGN KEY (sale_id, business_id) REFERENCES sales (id, business_id),
  FOREIGN KEY (product_id, business_id) REFERENCES products (id, business_id)
);

CREATE TABLE IF NOT EXISTS sale_payments (
  sale_id text NOT NULL,
  line_no integer NOT NULL,
  business_id text NOT NULL,
  method text NOT NULL CHECK (method IN ('cash', 'transfer', 'pos')),
  account_id text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  PRIMARY KEY (sale_id, line_no),
  FOREIGN KEY (sale_id, business_id) REFERENCES sales (id, business_id),
  FOREIGN KEY (account_id, business_id) REFERENCES accounts (id, business_id)
);

CREATE TABLE IF NOT EXISTS returns (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  sale_id text NOT NULL,
  branch_id text NOT NULL,
  at timestamptz NOT NULL,
  refund_method text NOT NULL CHECK (refund_method IN ('cash', 'transfer', 'account')),
  refund_account_id text,
  refund_amount bigint NOT NULL CHECK (refund_amount >= 0),
  reason text NOT NULL,
  UNIQUE (id, business_id),
  FOREIGN KEY (sale_id, business_id) REFERENCES sales (id, business_id),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (refund_account_id, business_id) REFERENCES accounts (id, business_id),
  CHECK ((refund_method = 'account') = (refund_account_id IS NULL))
);

CREATE TABLE IF NOT EXISTS return_lines (
  return_id text NOT NULL,
  line_no integer NOT NULL,
  business_id text NOT NULL,
  product_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (return_id, line_no),
  FOREIGN KEY (return_id, business_id) REFERENCES returns (id, business_id),
  FOREIGN KEY (product_id, business_id) REFERENCES products (id, business_id)
);

CREATE TABLE IF NOT EXISTS customer_payments (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  customer_id text NOT NULL,
  at timestamptz NOT NULL,
  account_id text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (customer_id, business_id) REFERENCES customers (id, business_id),
  FOREIGN KEY (account_id, business_id) REFERENCES accounts (id, business_id)
);

CREATE TABLE IF NOT EXISTS purchases (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  supplier_id text NOT NULL,
  at timestamptz NOT NULL,
  payment_account_id text,
  payment_amount bigint CHECK (payment_amount > 0),
  UNIQUE (id, business_id),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (supplier_id, business_id) REFERENCES suppliers (id, business_id),
  FOREIGN KEY (payment_account_id, business_id) REFERENCES accounts (id, business_id),
  CHECK ((payment_account_id IS NULL) = (payment_amount IS NULL))
);

CREATE TABLE IF NOT EXISTS purchase_lines (
  purchase_id text NOT NULL,
  line_no integer NOT NULL,
  business_id text NOT NULL,
  product_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_cost bigint NOT NULL CHECK (unit_cost >= 0),
  PRIMARY KEY (purchase_id, line_no),
  FOREIGN KEY (purchase_id, business_id) REFERENCES purchases (id, business_id),
  FOREIGN KEY (product_id, business_id) REFERENCES products (id, business_id)
);

CREATE TABLE IF NOT EXISTS supplier_payments (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  supplier_id text NOT NULL,
  at timestamptz NOT NULL,
  account_id text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (supplier_id, business_id) REFERENCES suppliers (id, business_id),
  FOREIGN KEY (account_id, business_id) REFERENCES accounts (id, business_id)
);

CREATE TABLE IF NOT EXISTS expenses (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  at timestamptz NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  account_id text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (account_id, business_id) REFERENCES accounts (id, business_id)
);

CREATE TABLE IF NOT EXISTS transfers (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  at timestamptz NOT NULL,
  from_account_id text NOT NULL,
  to_account_id text NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  note text NOT NULL,
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (from_account_id, business_id) REFERENCES accounts (id, business_id),
  FOREIGN KEY (to_account_id, business_id) REFERENCES accounts (id, business_id),
  CHECK (from_account_id <> to_account_id)
);

CREATE TABLE IF NOT EXISTS stock_adjustments (
  seq bigint GENERATED ALWAYS AS IDENTITY,
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  at timestamptz NOT NULL,
  product_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity <> 0),
  reason text NOT NULL,
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (product_id, business_id) REFERENCES products (id, business_id)
);

-- Who asked or did what, when, in which business and scope, and the outcome (standards rule 16).
CREATE TABLE IF NOT EXISTS audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  business_date date NOT NULL,
  user_id text NOT NULL,
  business_id text NOT NULL,
  action text NOT NULL,
  scope text NOT NULL,
  detail jsonb NOT NULL,
  outcome text NOT NULL,
  FOREIGN KEY (user_id, business_id) REFERENCES users (id, business_id)
);
-- Stock-in drafts (feature 04): prepared by Iva, recorded only when a permitted person confirms.
CREATE TABLE IF NOT EXISTS drafts (
  id text PRIMARY KEY,
  business_id text NOT NULL,
  branch_id text NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  supplier_id text NOT NULL,
  lines jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'discarded')),
  decided_by text,
  decided_at timestamptz,
  purchase_id text,
  FOREIGN KEY (branch_id, business_id) REFERENCES branches (id, business_id),
  FOREIGN KEY (supplier_id, business_id) REFERENCES suppliers (id, business_id),
  FOREIGN KEY (created_by, business_id) REFERENCES users (id, business_id),
  CHECK ((status = 'confirmed') = (purchase_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS audit_log_business_at ON audit_log (business_id, at);

CREATE INDEX IF NOT EXISTS sales_business ON sales (business_id, seq);
CREATE INDEX IF NOT EXISTS sale_lines_business ON sale_lines (business_id);
CREATE INDEX IF NOT EXISTS sale_payments_business ON sale_payments (business_id);
