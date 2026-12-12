// The shape of data/seed.json (domain/seed.md). Money is integer kobo; timestamps are ISO 8601 in Lagos time.

export type Id = string;
export type { Role } from "@/lib/people";
import type { Role } from "@/lib/people";

export type Meta = {
  description: string;
  demoToday: string;
  periodStart: string;
  timezone: string;
  currency: string;
  money: string;
  generatedBy: string;
};

export type Business = { id: Id; slug: string; name: string };
export type Branch = { id: Id; businessId: Id; name: string; code: string };
export type User = { id: Id; businessId: Id; name: string; email: string; role: Role; branchIds: Id[] };
export type Account = { id: Id; businessId: Id; branchId: Id; kind: "till" | "bank"; name: string };
export type Product = {
  id: Id;
  businessId: Id;
  name: string;
  category: string;
  unit: string;
  unitPrice: number;
  unitCost: number;
  reorderLevel: number;
};
export type Customer = { id: Id; businessId: Id; name: string; phone: string; creditLimit: number };
export type Supplier = { id: Id; businessId: Id; name: string };

export type Opening = {
  date: string;
  stock: { branchId: Id; productId: Id; quantity: number }[];
  money: { accountId: Id; amount: number }[];
  customerBalances: { branchId: Id; customerId: Id; amount: number }[];
  supplierBalances: { branchId: Id; supplierId: Id; amount: number }[];
};

export type SaleLine = { productId: Id; quantity: number; unitPrice: number };
export type Payment = { method: "cash" | "transfer" | "pos"; accountId: Id; amount: number };
export type Sale = {
  id: Id;
  number: string;
  businessId: Id;
  branchId: Id;
  at: string;
  customerId: Id | null;
  cashierId: Id;
  lines: SaleLine[];
  payments: Payment[];
  status: "completed" | "voided";
  voidedAt?: string;
  voidReason?: string;
};
export type Return = {
  id: Id;
  businessId: Id;
  saleId: Id;
  branchId: Id;
  at: string;
  lines: { productId: Id; quantity: number }[];
  // accountId is null when the refund is credited to the customer's account (method "account").
  refund: { method: "cash" | "transfer" | "account"; accountId: Id | null; amount: number };
  reason: string;
};
export type CustomerPayment = { id: Id; businessId: Id; branchId: Id; customerId: Id; at: string; accountId: Id; amount: number };
export type Purchase = {
  id: Id;
  businessId: Id;
  branchId: Id;
  supplierId: Id;
  at: string;
  lines: { productId: Id; quantity: number; unitCost: number }[];
  payment: { accountId: Id; amount: number } | null; // null: owed to the supplier
};
export type SupplierPayment = { id: Id; businessId: Id; branchId: Id; supplierId: Id; at: string; accountId: Id; amount: number };
export type Expense = {
  id: Id;
  businessId: Id;
  branchId: Id;
  at: string;
  category: string;
  description: string;
  accountId: Id;
  amount: number;
};
export type Transfer = {
  id: Id;
  businessId: Id;
  branchId: Id;
  at: string;
  fromAccountId: Id;
  toAccountId: Id;
  amount: number;
  note: string;
};
export type StockAdjustment = { id: Id; businessId: Id; branchId: Id; at: string; productId: Id; quantity: number; reason: string };

export type Seed = {
  meta: Meta;
  businesses: Business[];
  branches: Branch[];
  users: User[];
  accounts: Account[];
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  opening: Opening;
  sales: Sale[];
  returns: Return[];
  customerPayments: CustomerPayment[];
  purchases: Purchase[];
  supplierPayments: SupplierPayment[];
  expenses: Expense[];
  transfers: Transfer[];
  stockAdjustments: StockAdjustment[];
};

/** Everything one business owns, and nothing of any other business. */
export type Facts = {
  readonly [K in Exclude<keyof Seed, "meta" | "businesses">]: Seed[K] extends unknown[] ? readonly Seed[K][number][] : Seed[K];
} & { readonly business: Business };
