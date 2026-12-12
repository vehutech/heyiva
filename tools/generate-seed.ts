// tools/generate-seed.ts
// Builds the synthetic demo data (data/seed.json), deterministically, and checks it is
// internally consistent: stock never goes below zero, every sale's payments never exceed its total, walk-in sales are
// paid in full, credit stays within limits, every return returns no more than was sold. Then it works out the
// expected answers with its own reference implementation of domain/accounting.md (specs/expected-answers.json
// and .md). Same input, same output, every run.
//
// Run from the repository root: pnpm seed. The coding agent never runs or edits this file: it is the answer key.

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const KIT = join(dirname(fileURLToPath(import.meta.url)), "..");
const N = (naira: number) => Math.round(naira * 100); // naira to kobo, exact for whole and half naira

// ── A tiny deterministic random source ────────────────────────────────────
let s = 20261212;
const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

// ── Types: the shape of seed.json (documented in domain/seed.md) ──────
type Id = string;
type Line = { productId: Id; quantity: number; unitPrice: number };
type Payment = { method: "cash" | "transfer" | "pos"; accountId: Id; amount: number };
type Sale = { id: Id; number: string; businessId: Id; branchId: Id; at: string; customerId: Id | null; cashierId: Id;
  lines: Line[]; payments: Payment[]; status: "completed" | "voided"; voidedAt?: string; voidReason?: string };
type Return = { id: Id; businessId: Id; saleId: Id; branchId: Id; at: string; lines: { productId: Id; quantity: number }[];
  refund: { method: "cash" | "transfer" | "account"; accountId: Id | null; amount: number }; reason: string };
type Purchase = { id: Id; businessId: Id; branchId: Id; supplierId: Id; at: string; lines: { productId: Id; quantity: number; unitCost: number }[];
  payment: { accountId: Id; amount: number } | null };
type Expense = { id: Id; businessId: Id; branchId: Id; at: string; category: string; description: string; accountId: Id; amount: number };
type Transfer = { id: Id; businessId: Id; branchId: Id; at: string; fromAccountId: Id; toAccountId: Id; amount: number; note: string };
type CustomerPayment = { id: Id; businessId: Id; branchId: Id; customerId: Id; at: string; accountId: Id; amount: number };
type SupplierPayment = { id: Id; businessId: Id; branchId: Id; supplierId: Id; at: string; accountId: Id; amount: number };
type Adjustment = { id: Id; businessId: Id; branchId: Id; at: string; productId: Id; quantity: number; reason: string };

const DEMO_TODAY = "2026-12-12";
const PERIOD_START = "2026-11-01";
const at = (day: string, hh: number, mm = 0) => `${day}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+01:00`;
const dayOf = (iso: string) => iso.slice(0, 10);
const days: string[] = [];
for (let d = new Date(`${PERIOD_START}T12:00:00Z`); d.toISOString().slice(0, 10) <= DEMO_TODAY; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));

// ── Master data ────────────────────────────────────────────────────────────
const businesses = [
  { id: "biz_adaeze", slug: "adaeze", name: "Adaeze Stores" },
  { id: "biz_bola", slug: "bola", name: "Bola Stores" },
];
const branches = [
  { id: "br_ikeja", businessId: "biz_adaeze", name: "Ikeja", code: "IKJ" },
  { id: "br_lekki", businessId: "biz_adaeze", name: "Lekki", code: "LKK" },
  { id: "br_yaba", businessId: "biz_bola", name: "Yaba", code: "YBA" },
];
const users = [
  { id: "usr_adaeze", businessId: "biz_adaeze", name: "Adaeze Okafor", email: "adaeze@adaeze.demo", role: "owner", branchIds: ["br_ikeja", "br_lekki"] },
  { id: "usr_tunde", businessId: "biz_adaeze", name: "Tunde Bakare", email: "tunde@adaeze.demo", role: "manager", branchIds: ["br_lekki"] },
  { id: "usr_chiamaka", businessId: "biz_adaeze", name: "Chiamaka Eze", email: "chiamaka@adaeze.demo", role: "sales", branchIds: ["br_ikeja"] },
  { id: "usr_bola", businessId: "biz_bola", name: "Bola Adeyemi", email: "bola@bola.demo", role: "owner", branchIds: ["br_yaba"] },
];
const accounts = branches.flatMap((b) => [
  { id: `acc_${b.code.toLowerCase()}_till`, businessId: b.businessId, branchId: b.id, kind: "till", name: `${b.name} till` },
  { id: `acc_${b.code.toLowerCase()}_bank`, businessId: b.businessId, branchId: b.id, kind: "bank", name: `${b.name} bank account` },
]);
const till = (br: Id) => accounts.find((a) => a.branchId === br && a.kind === "till")!.id;
const bank = (br: Id) => accounts.find((a) => a.branchId === br && a.kind === "bank")!.id;

const catalogue: [string, string, string, string, number, number, number][] = [
  // id, name, category, unit, price (naira), cost (naira), reorder level
  ["prd_rice", "Rice 50kg", "Grains", "bag", 78000, 68000, 6],
  ["prd_beans", "Beans 50kg", "Grains", "bag", 95000, 84000, 4],
  ["prd_garri", "Garri 10kg", "Grains", "bag", 9000, 7700, 10],
  ["prd_semo", "Semovita 10kg", "Grains", "bag", 12500, 10900, 8],
  ["prd_oil", "Vegetable oil 5L", "Cooking", "bottle", 14500, 12600, 12],
  ["prd_tomato", "Tomato paste (carton of 50)", "Cooking", "carton", 16500, 14200, 6],
  ["prd_noodles", "Noodles (carton of 40)", "Cooking", "carton", 9800, 8600, 15],
  ["prd_milk", "Milk 1L (carton of 12)", "Drinks", "carton", 21600, 18900, 8],
  ["prd_water", "Bottled water (pack of 12)", "Drinks", "pack", 2500, 1900, 20],
  ["prd_sugar", "Sugar 1kg", "Cooking", "pack", 1500, 1250, 30],
  ["prd_detergent", "Detergent 1kg", "Household", "pack", 3200, 2600, 15],
  ["prd_toothpaste", "Toothpaste 140g", "Household", "tube", 1300, 1050, 20],
];
const products = [
  ...catalogue.map(([id, name, category, unit, price, cost, reorderLevel]) => ({
    id, businessId: "biz_adaeze", name, category, unit, unitPrice: N(price), unitCost: N(cost), reorderLevel,
  })),
  { id: "prd_bola_rice", businessId: "biz_bola", name: "Rice 50kg", category: "Grains", unit: "bag", unitPrice: N(80000), unitCost: N(70000), reorderLevel: 3 },
  { id: "prd_bola_oil", businessId: "biz_bola", name: "Vegetable oil 5L", category: "Cooking", unit: "bottle", unitPrice: N(15000), unitCost: N(12900), reorderLevel: 5 },
];
const P = (id: Id) => products.find((p) => p.id === id)!;
const customers = [
  { id: "cus_ngozi", businessId: "biz_adaeze", name: "Mama Ngozi Provisions", phone: "0803 000 1001", creditLimit: N(500000) },
  { id: "cus_emeka", businessId: "biz_adaeze", name: "Emeka Mini Mart", phone: "0803 000 1002", creditLimit: N(400000) },
  { id: "cus_halima", businessId: "biz_adaeze", name: "Halima Kitchen", phone: "0803 000 1003", creditLimit: N(250000) },
  { id: "cus_grace", businessId: "biz_adaeze", name: "Grace Catering", phone: "0803 000 1004", creditLimit: N(300000) },
  { id: "cus_seyi", businessId: "biz_bola", name: "Seyi Foods", phone: "0803 000 2001", creditLimit: N(200000) },
];
const suppliers = [
  { id: "sup_lagos_grains", businessId: "biz_adaeze", name: "Lagos Grains Ltd" },
  { id: "sup_coastal", businessId: "biz_adaeze", name: "Coastal Distributors" },
  { id: "sup_unity", businessId: "biz_adaeze", name: "Unity Household Supplies" },
  { id: "sup_yaba_wholesale", businessId: "biz_bola", name: "Yaba Wholesale" },
];
const supplierFor = (pid: Id) => (pid === "prd_bola_rice" || pid === "prd_bola_oil") ? "sup_yaba_wholesale"
  : ["prd_rice", "prd_beans", "prd_garri", "prd_semo"].includes(pid) ? "sup_lagos_grains"
  : ["prd_detergent", "prd_toothpaste"].includes(pid) ? "sup_unity" : "sup_coastal";

// ── Opening position on 2026-11-01, before any event ──────────────────────
const openingStock: { branchId: Id; productId: Id; quantity: number }[] = [];
for (const br of ["br_ikeja", "br_lekki"]) for (const p of products.filter((x) => x.businessId === "biz_adaeze"))
  openingStock.push({ branchId: br, productId: p.id, quantity: p.reorderLevel * 3 });
openingStock.push({ branchId: "br_yaba", productId: "prd_bola_rice", quantity: 12 }, { branchId: "br_yaba", productId: "prd_bola_oil", quantity: 20 });
const FLOAT = N(50000);
const openingCustomers = [
  { branchId: "br_ikeja", customerId: "cus_ngozi", amount: N(120000) },
  { branchId: "br_lekki", customerId: "cus_grace", amount: N(85000) },
];
const openingSuppliers = [
  { branchId: "br_ikeja", supplierId: "sup_lagos_grains", amount: N(340000) },
];

// ── Event generation with a running state, so nothing impossible is ever written ─
const sales: Sale[] = []; const returns: Return[] = []; const purchases: Purchase[] = []; const expenses: Expense[] = [];
const transfers: Transfer[] = []; const customerPayments: CustomerPayment[] = []; const supplierPayments: SupplierPayment[] = [];
const adjustments: Adjustment[] = [];
const stock = new Map<string, number>(); const k = (br: Id, p: Id) => `${br}|${p}`;
for (const o of openingStock) stock.set(k(o.branchId, o.productId), o.quantity);
const money = new Map<Id, number>(); for (const a of accounts) money.set(a.id, a.kind === "till" ? FLOAT : 0);
const owedByCustomer = new Map<string, number>(); for (const o of openingCustomers) owedByCustomer.set(k(o.branchId, o.customerId), o.amount);
const owedToSupplier = new Map<string, number>(); for (const o of openingSuppliers) owedToSupplier.set(k(o.branchId, o.supplierId), o.amount);
const seq = new Map<Id, number>();
const nextNumber = (br: Id) => { const n = (seq.get(br) ?? 0) + 1; seq.set(br, n); return `${branches.find((b) => b.id === br)!.code}-${String(n).padStart(5, "0")}`; };
let idn = 0; const nid = (p: string) => `${p}_${String(++idn).padStart(5, "0")}`;
const bizOf = (br: Id) => branches.find((b) => b.id === br)!.businessId;
const cashierOf = (br: Id) => br === "br_ikeja" ? "usr_chiamaka" : br === "br_lekki" ? "usr_tunde" : "usr_bola";
const fail = (m: string): never => { throw new Error(m); };

function recordSale(br: Id, when: string, customerId: Id | null, lines: Line[], payments: Payment[], voided?: { at: string; reason: string }): Sale {
  const total = lines.reduce((t, l) => t + l.quantity * l.unitPrice, 0);
  const paid = payments.reduce((t, p) => t + p.amount, 0);
  if (paid > total) fail(`sale pays more than its total at ${when}`);
  if (!customerId && paid !== total) fail(`walk-in sale not paid in full at ${when}`);
  const sale: Sale = { id: nid("sal"), number: nextNumber(br), businessId: bizOf(br), branchId: br, at: when, customerId, cashierId: cashierOf(br),
    lines, payments, status: voided ? "voided" : "completed", ...(voided ? { voidedAt: voided.at, voidReason: voided.reason } : {}) };
  sales.push(sale);
  if (voided) return sale; // a voided sale moves nothing
  for (const l of lines) {
    const q = (stock.get(k(br, l.productId)) ?? 0) - l.quantity;
    if (q < 0) fail(`stock below zero for ${l.productId} at ${br} on ${when}`);
    stock.set(k(br, l.productId), q);
  }
  for (const p of payments) money.set(p.accountId, money.get(p.accountId)! + p.amount);
  if (customerId && total > paid) {
    const c = customers.find((x) => x.id === customerId)!;
    const owed = (owedByCustomer.get(k(br, customerId)) ?? 0) + (total - paid);
    if (owed > c.creditLimit) fail(`credit limit passed for ${customerId} on ${when}`);
    owedByCustomer.set(k(br, customerId), owed);
  }
  return sale;
}

function payMix(br: Id, total: number, cashShare: number): Payment[] {
  if (rnd() < cashShare) return [{ method: "cash", accountId: till(br), amount: total }];
  return [{ method: rnd() < 0.6 ? "transfer" : "pos", accountId: bank(br), amount: total }];
}

function restock(br: Id, day: string, hh: number) {
  const lines: Purchase["lines"] = [];
  const bySupplier = new Map<Id, Purchase["lines"]>();
  for (const p of products.filter((x) => x.businessId === bizOf(br))) {
    const q = stock.get(k(br, p.id)) ?? 0;
    if (q <= p.reorderLevel * 1.5) {
      const add = p.reorderLevel * 3 - q + p.reorderLevel;
      const sup = supplierFor(p.id);
      bySupplier.set(sup, [...(bySupplier.get(sup) ?? []), { productId: p.id, quantity: add, unitCost: p.unitCost }]);
    }
  }
  for (const [sup, ls] of bySupplier) {
    const total = ls.reduce((t, l) => t + l.quantity * l.unitCost, 0);
    const onCredit = rnd() < 0.35;
    const payNow = onCredit ? 0 : total;
    if (payNow > 0 && money.get(bank(br))! < payNow) { /* bank short: buy on credit */ }
    const actuallyPay = payNow > 0 && money.get(bank(br))! >= payNow ? payNow : 0;
    purchases.push({ id: nid("pur"), businessId: bizOf(br), branchId: br, supplierId: sup, at: at(day, hh, int(0, 50)), lines: ls,
      payment: actuallyPay ? { accountId: bank(br), amount: actuallyPay } : null });
    for (const l of ls) stock.set(k(br, l.productId), (stock.get(k(br, l.productId)) ?? 0) + l.quantity);
    if (actuallyPay) money.set(bank(br), money.get(bank(br))! - actuallyPay);
    else owedToSupplier.set(k(br, sup), (owedToSupplier.get(k(br, sup)) ?? 0) + total);
    lines.push(...ls);
  }
}

function expense(br: Id, when: string, category: string, description: string, from: "till" | "bank", amount: number) {
  const acc = from === "till" ? till(br) : bank(br);
  if (money.get(acc)! < amount) fail(`${acc} cannot pay ${description} on ${when}`);
  money.set(acc, money.get(acc)! - amount);
  expenses.push({ id: nid("exp"), businessId: bizOf(br), branchId: br, at: when, category, description, accountId: acc, amount });
}

// Every money account starts the period with this much in the bank (the owner's opening deposit, captured on 1 Nov).
const OPENING_BANK: Record<Id, number> = { acc_ikj_bank: N(1500000), acc_lkk_bank: N(900000), acc_yba_bank: N(400000) };
for (const [acc, amt] of Object.entries(OPENING_BANK)) money.set(acc, amt);

const adaezeBranches = ["br_ikeja", "br_lekki"];
const sellable = products.filter((p) => p.businessId === "biz_adaeze");
for (const day of days.filter((d) => d < DEMO_TODAY)) {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  if (dow === 0) continue; // closed on Sundays
  for (const br of adaezeBranches) {
    if (dow === 1) restock(br, day, 8); // Monday morning restock
    const count = br === "br_ikeja" ? int(5, 9) : int(3, 7);
    for (let i = 0; i < count; i++) {
      const lines: Line[] = [];
      for (let j = 0; j < int(1, 3); j++) {
        const p = pick(sellable);
        const have = stock.get(k(br, p.id)) ?? 0;
        const q = Math.min(have - lines.filter((l) => l.productId === p.id).reduce((t, l) => t + l.quantity, 0), p.unitPrice > N(50000) ? int(1, 2) : int(1, 6));
        if (q > 0 && !lines.some((l) => l.productId === p.id)) lines.push({ productId: p.id, quantity: q, unitPrice: p.unitPrice });
      }
      if (!lines.length) continue;
      const total = lines.reduce((t, l) => t + l.quantity * l.unitPrice, 0);
      const when = at(day, 9 + Math.floor((i * 9) / count), int(0, 59));
      let customerId: Id | null = null; let payments = payMix(br, total, 0.45);
      if (rnd() < 0.12) {
        const c = pick(customers.filter((x) => x.businessId === "biz_adaeze"));
        const owed = owedByCustomer.get(k(br, c.id)) ?? 0;
        const paidNow = rnd() < 0.5 ? 0 : Math.round(total / 2 / 100) * 100;
        if (owed + total - paidNow <= c.creditLimit) {
          customerId = c.id;
          payments = paidNow ? [{ method: "transfer", accountId: bank(br), amount: paidNow }] : [];
        }
      }
      const voidIt = rnd() < 0.02 ? { at: when.replace(/T(\d\d)/, (_m, h) => `T${String(Number(h)).padStart(2, "0")}`), reason: "Rung up by mistake" } : undefined;
      recordSale(br, when, customerId, lines, payments, voidIt);
    }
    // A customer pays something off now and then
    for (const c of customers.filter((x) => x.businessId === "biz_adaeze")) {
      const owed = owedByCustomer.get(k(br, c.id)) ?? 0;
      if (owed > N(60000) && rnd() < 0.15) {
        const amount = Math.round((owed * 0.5) / 100000) * 100000 || N(10000);
        customerPayments.push({ id: nid("cpy"), businessId: "biz_adaeze", branchId: br, customerId: c.id, at: at(day, 17, int(0, 30)), accountId: bank(br), amount });
        owedByCustomer.set(k(br, c.id), owed - amount); money.set(bank(br), money.get(bank(br))! + amount);
      }
    }
    // Fridays: pay a supplier something
    if (dow === 5) for (const sup of suppliers.filter((x) => x.businessId === "biz_adaeze")) {
      const owed = owedToSupplier.get(k(br, sup.id)) ?? 0;
      const amount = Math.min(owed, Math.floor((money.get(bank(br))! * 0.4) / 1000000) * 1000000);
      if (amount > 0) {
        supplierPayments.push({ id: nid("spy"), businessId: "biz_adaeze", branchId: br, supplierId: sup.id, at: at(day, 15, int(0, 40)), accountId: bank(br), amount });
        owedToSupplier.set(k(br, sup.id), owed - amount); money.set(bank(br), money.get(bank(br))! - amount);
      }
    }
    // Running costs
    if (day === "2026-11-02" || day === "2026-12-01") expense(br, at(day, 8, 30), "Rent", `${day.slice(0, 7) === "2026-11" ? "November" : "December"} shop rent`, "bank", br === "br_ikeja" ? N(250000) : N(200000));
    if (day === "2026-11-28") expense(br, at(day, 16), "Salaries", "November salaries", "bank", br === "br_ikeja" ? N(320000) : N(240000));
    if (dow === 3) expense(br, at(day, 12), "Generator fuel", "Diesel for the generator", "till", N(int(18, 26) * 1000));
    if (dow === 6) expense(br, at(day, 18), "Transport", "Deliveries and errands", "till", N(int(5, 12) * 1000));
    // A return now and then, from an earlier sale of this branch
    if (rnd() < 0.08) {
      const done = sales.filter((x) => x.branchId === br && x.status === "completed" && x.customerId === null && dayOf(x.at) < day && !returns.some((r) => r.saleId === x.id));
      if (done.length) {
        const sale = pick(done); const l = sale.lines[0];
        const amount = l.unitPrice; const method = sale.payments[0].method === "cash" ? "cash" : "transfer";
        const acc = method === "cash" ? till(br) : bank(br);
        if (money.get(acc)! >= amount) {
          returns.push({ id: nid("ret"), businessId: "biz_adaeze", saleId: sale.id, branchId: br, at: at(day, 11, int(0, 59)),
            lines: [{ productId: l.productId, quantity: 1 }], refund: { method, accountId: acc, amount }, reason: "Customer changed their mind" });
          money.set(acc, money.get(acc)! - amount); stock.set(k(br, l.productId), stock.get(k(br, l.productId))! + 1);
        }
      }
    }
    // Evening: bank the till down to the float
    const extra = money.get(till(br))! - FLOAT;
    if (extra > 0) {
      transfers.push({ id: nid("trf"), businessId: "biz_adaeze", branchId: br, at: at(day, 19, 30), fromAccountId: till(br), toAccountId: bank(br), amount: extra, note: "Cash banked at close" });
      money.set(till(br), FLOAT); money.set(bank(br), money.get(bank(br))! + extra);
    }
  }
}
// Two damaged items written off
for (const [br, pid, day] of [["br_ikeja", "prd_milk", "2026-11-19"], ["br_lekki", "prd_oil", "2026-12-03"]] as const) {
  const q = stock.get(k(br, pid))!; if (q < 1) fail("nothing to write off");
  adjustments.push({ id: nid("adj"), businessId: "biz_adaeze", branchId: br, at: at(day, 10), productId: pid, quantity: -1, reason: "Damaged" });
  stock.set(k(br, pid), q - 1);
}

// ── Today, written by hand so the film's figures are the data's figures ───
// Ikeja sells 812,000 (52,000 of it in cash); Lekki sells 436,500 (34,000 in cash). One Ikeja sale is voided.
const T = (br: Id, hh: number, mm: number, customerId: Id | null, ls: [Id, number][], pays: [Payment["method"], number][], voided?: string) =>
  recordSale(br, at(DEMO_TODAY, hh, mm), customerId, ls.map(([p, q]) => ({ productId: p, quantity: q, unitPrice: P(p).unitPrice })),
    pays.map(([m, a]) => ({ method: m, accountId: m === "cash" ? till(br) : bank(br), amount: N(a) })),
    voided ? { at: at(DEMO_TODAY, hh, mm + 4), reason: voided } : undefined);
// Make sure today's needs are in stock (an early-morning delivery), then sell.
for (const [br, need] of [["br_ikeja", { prd_rice: 6, prd_beans: 3, prd_oil: 4, prd_milk: 6, prd_noodles: 6, prd_tomato: 4, prd_semo: 3, prd_garri: 4, prd_water: 3, prd_sugar: 3 }],
  ["br_lekki", { prd_beans: 4, prd_oil: 5, prd_milk: 3, prd_detergent: 6, prd_toothpaste: 10, prd_noodles: 3, prd_sugar: 3 }]] as const) {
  const ls: Purchase["lines"] = [];
  for (const [pid, q] of Object.entries(need)) { const have = stock.get(k(br, pid)) ?? 0; if (have < q) ls.push({ productId: pid, quantity: q - have + P(pid).reorderLevel, unitCost: P(pid).unitCost }); }
  if (ls.length) {
    const groups = new Map<Id, Purchase["lines"]>(); for (const l of ls) { const sp = supplierFor(l.productId); groups.set(sp, [...(groups.get(sp) ?? []), l]); }
    for (const [sp, g] of groups) {
      const total = g.reduce((t, l) => t + l.quantity * l.unitCost, 0);
      purchases.push({ id: nid("pur"), businessId: "biz_adaeze", branchId: br, supplierId: sp, at: at(DEMO_TODAY, 7, 30), lines: g, payment: null });
      owedToSupplier.set(k(br, sp), (owedToSupplier.get(k(br, sp)) ?? 0) + total);
      for (const l of g) stock.set(k(br, l.productId), (stock.get(k(br, l.productId)) ?? 0) + l.quantity);
    }
  }
}
T("br_ikeja", 9, 5, null, [["prd_rice", 4]], [["transfer", 312000]]);
T("br_ikeja", 9, 40, null, [["prd_rice", 1]], [["cash", 78000]], "Customer left before paying");
T("br_ikeja", 10, 20, null, [["prd_beans", 2], ["prd_oil", 3]], [["pos", 233500]]);
T("br_ikeja", 11, 45, "cus_ngozi", [["prd_milk", 5]], [["transfer", 80000]]);
T("br_ikeja", 13, 10, null, [["prd_noodles", 5], ["prd_tomato", 3]], [["cash", 52000], ["transfer", 46500]]);
T("br_ikeja", 15, 30, null, [["prd_semo", 2], ["prd_garri", 3], ["prd_water", 2], ["prd_sugar", 2]], [["transfer", 60000]]);
T("br_lekki", 9, 50, null, [["prd_beans", 3]], [["transfer", 285000]]);
T("br_lekki", 12, 15, null, [["prd_oil", 4], ["prd_milk", 2]], [["pos", 101200]]);
T("br_lekki", 14, 40, null, [["prd_detergent", 5], ["prd_toothpaste", 9], ["prd_noodles", 2], ["prd_sugar", 2]], [["cash", 34000], ["transfer", 16300]]);

// ── Bola Stores: a small business that exists to prove isolation ─────────
for (const [hh, ls, pay] of [[10, [["prd_bola_rice", 2]], 160000], [12, [["prd_bola_oil", 3]], 45000], [16, [["prd_bola_rice", 1], ["prd_bola_oil", 2]], 110000]] as const) {
  recordSale("br_yaba", at(DEMO_TODAY, hh, 15), null, ls.map(([p, q]) => ({ productId: p, quantity: q, unitPrice: P(p).unitPrice })),
    [{ method: "transfer", accountId: bank("br_yaba"), amount: N(pay) }]);
}

// ── Write the seed ─────────────────────────────────────────────────────────
const byTime = <T extends { at: string }>(a: T[]) => [...a].sort((x, y) => x.at.localeCompare(y.at));
const seed = {
  meta: {
    description: "Synthetic demo data for Hey Iva. Every name, business and figure is made up.",
    demoToday: DEMO_TODAY, periodStart: PERIOD_START, timezone: "Africa/Lagos", currency: "NGN",
    money: "Every amount is an integer number of kobo (100 kobo = 1 naira).",
    generatedBy: "tools/generate-seed.ts",
  },
  businesses, branches, users, accounts, products, customers, suppliers,
  opening: {
    date: PERIOD_START,
    stock: openingStock,
    money: accounts.map((a) => ({ accountId: a.id, amount: a.kind === "till" ? FLOAT : OPENING_BANK[a.id] })),
    customerBalances: openingCustomers,
    supplierBalances: openingSuppliers,
  },
  sales: byTime(sales), returns: byTime(returns), customerPayments: byTime(customerPayments), purchases: byTime(purchases),
  supplierPayments: byTime(supplierPayments), expenses: byTime(expenses), transfers: byTime(transfers), stockAdjustments: byTime(adjustments),
};
writeFileSync(join(KIT, "data", "seed.json"), JSON.stringify(seed, null, 1) + "\n");

// ── Reference implementation of domain/accounting.md (the oracle) ─────
type Seed = typeof seed;
const inRange = (iso: string, from: string, to: string) => dayOf(iso) >= from && dayOf(iso) <= to;
const lineTotal = (ls: { quantity: number; unitPrice: number }[]) => ls.reduce((t, l) => t + l.quantity * l.unitPrice, 0);
const brs = (sd: Seed, biz: Id, br: Id | "all") => sd.branches.filter((b) => b.businessId === biz && (br === "all" || b.id === br)).map((b) => b.id);

function salesSummary(sd: Seed, biz: Id, br: Id | "all", from: string, to: string) {
  const ids = brs(sd, biz, br);
  const done = sd.sales.filter((x) => ids.includes(x.branchId) && x.status === "completed" && inRange(x.at, from, to));
  const voided = sd.sales.filter((x) => ids.includes(x.branchId) && x.status === "voided" && inRange(x.at, from, to));
  const rets = sd.returns.filter((r) => ids.includes(r.branchId) && inRange(r.at, from, to));
  const gross = done.reduce((t, x) => t + lineTotal(x.lines), 0);
  const paidAtSale = done.reduce((t, x) => t + x.payments.reduce((u, p) => u + p.amount, 0), 0);
  const returnsValue = rets.reduce((t, r) => t + r.refund.amount, 0);
  return { from, to, salesCount: done.length, grossSales: gross, voidedCount: voided.length, returnsCount: rets.length, returnsValue,
    netSales: gross - returnsValue, paidAtSale, onAccount: gross - paidAtSale };
}
function costOfReturn(sd: Seed, r: Return) { return r.lines.reduce((t, l) => t + l.quantity * P(l.productId).unitCost, 0); }
function profit(sd: Seed, biz: Id, br: Id | "all", from: string, to: string) {
  const ids = brs(sd, biz, br); const s = salesSummary(sd, biz, br, from, to);
  const done = sd.sales.filter((x) => ids.includes(x.branchId) && x.status === "completed" && inRange(x.at, from, to));
  const cogsSold = done.reduce((t, x) => t + x.lines.reduce((u, l) => u + l.quantity * P(l.productId).unitCost, 0), 0);
  const cogsReturned = sd.returns.filter((r) => ids.includes(r.branchId) && inRange(r.at, from, to)).reduce((t, r) => t + costOfReturn(sd, r), 0);
  const writeOffs = sd.stockAdjustments.filter((a) => ids.includes(a.branchId) && inRange(a.at, from, to)).reduce((t, a) => t + -a.quantity * P(a.productId).unitCost, 0);
  const exps = sd.expenses.filter((e) => ids.includes(e.branchId) && inRange(e.at, from, to)).reduce((t, e) => t + e.amount, 0);
  const cogs = cogsSold - cogsReturned;
  const grossProfit = s.netSales - cogs;
  return { from, to, netSales: s.netSales, costOfGoodsSold: cogs, grossProfit, stockWrittenOff: writeOffs, expenses: exps, netProfit: grossProfit - writeOffs - exps };
}
function moneyPosition(sd: Seed, biz: Id, br: Id | "all", asOf: string) {
  const ids = brs(sd, biz, br);
  const accs = sd.accounts.filter((a) => ids.includes(a.branchId));
  const bal = (acc: Id) => {
    let b = sd.opening.money.find((m) => m.accountId === acc)!.amount;
    const upTo = (iso: string) => dayOf(iso) <= asOf;
    for (const x of sd.sales) if (x.status === "completed" && upTo(x.at)) for (const p of x.payments) if (p.accountId === acc) b += p.amount;
    for (const r of sd.returns) if (upTo(r.at) && r.refund.accountId === acc) b -= r.refund.amount;
    for (const c of sd.customerPayments) if (upTo(c.at) && c.accountId === acc) b += c.amount;
    for (const p of sd.purchases) if (upTo(p.at) && p.payment?.accountId === acc) b -= p.payment.amount;
    for (const p of sd.supplierPayments) if (upTo(p.at) && p.accountId === acc) b -= p.amount;
    for (const e of sd.expenses) if (upTo(e.at) && e.accountId === acc) b -= e.amount;
    for (const t of sd.transfers) if (upTo(t.at)) { if (t.fromAccountId === acc) b -= t.amount; if (t.toAccountId === acc) b += t.amount; }
    if (b < 0) fail(`${acc} below zero on ${asOf}`);
    return b;
  };
  const list = accs.map((a) => ({ accountId: a.id, name: a.name, kind: a.kind, balance: bal(a.id) }));
  const sum = (kind: string) => list.filter((a) => a.kind === kind).reduce((t, a) => t + a.balance, 0);
  return { asOf, cashInTill: sum("till"), cashAtBank: sum("bank"), total: sum("till") + sum("bank"), accounts: list };
}
function customerBalances(sd: Seed, biz: Id, br: Id | "all", asOf: string) {
  const ids = brs(sd, biz, br); const upTo = (iso: string) => dayOf(iso) <= asOf;
  const rows = sd.customers.filter((c) => c.businessId === biz).map((c) => {
    let b = sd.opening.customerBalances.filter((o) => o.customerId === c.id && ids.includes(o.branchId)).reduce((t, o) => t + o.amount, 0);
    for (const x of sd.sales) if (x.status === "completed" && x.customerId === c.id && ids.includes(x.branchId) && upTo(x.at)) b += lineTotal(x.lines) - x.payments.reduce((t, p) => t + p.amount, 0);
    for (const r of sd.returns) { const sale = sd.sales.find((x) => x.id === r.saleId)!; if (sale.customerId === c.id && r.refund.method === "account" && ids.includes(r.branchId) && upTo(r.at)) b -= r.refund.amount; }
    for (const p of sd.customerPayments) if (p.customerId === c.id && ids.includes(p.branchId) && upTo(p.at)) b -= p.amount;
    if (b < 0) fail(`customer ${c.id} below zero`);
    return { customerId: c.id, name: c.name, balance: b, creditLimit: c.creditLimit };
  }).filter((r) => r.balance > 0).sort((a, b) => b.balance - a.balance);
  return { asOf, customersOwing: rows.length, totalOwed: rows.reduce((t, r) => t + r.balance, 0), customers: rows };
}
function stockLevels(sd: Seed, biz: Id, br: Id | "all") {
  const ids = brs(sd, biz, br);
  const qtyAt = (pid: Id, b: Id) => {
    let q = sd.opening.stock.filter((o) => o.productId === pid && o.branchId === b).reduce((t, o) => t + o.quantity, 0);
    for (const x of sd.sales) if (x.status === "completed" && x.branchId === b) for (const l of x.lines) if (l.productId === pid) q -= l.quantity;
    for (const r of sd.returns) if (r.branchId === b) for (const l of r.lines) if (l.productId === pid) q += l.quantity;
    for (const u of sd.purchases) if (u.branchId === b) for (const l of u.lines) if (l.productId === pid) q += l.quantity;
    for (const a of sd.stockAdjustments) if (a.branchId === b && a.productId === pid) q += a.quantity;
    return q;
  };
  const name = (b: Id) => sd.branches.find((x) => x.id === b)!.name;
  const rows = sd.products.filter((p) => p.businessId === biz).map((p) => {
    const per = ids.map((b) => ({ branch: name(b), quantity: qtyAt(p.id, b), low: qtyAt(p.id, b) <= p.reorderLevel }));
    const quantity = per.reduce((t, x) => t + x.quantity, 0);
    const lowAt = per.filter((x) => x.low).map((x) => x.branch);
    return { productId: p.id, name: p.name, unit: p.unit, quantity, reorderLevel: p.reorderLevel, low: lowAt.length > 0, lowAt,
      ...(ids.length > 1 ? { byBranch: per.map(({ branch, quantity: q }) => ({ branch, quantity: q })) } : {}), valueAtCost: quantity * p.unitCost };
  });
  return { products: rows, lowCount: rows.filter((r) => r.low).length,
    low: rows.filter((r) => r.low).map((r) => ids.length > 1 ? `${r.name} (${r.lowAt.join(", ")})` : r.name),
    unitsInStock: rows.reduce((t, r) => t + r.quantity, 0), valueAtCost: rows.reduce((t, r) => t + r.valueAtCost, 0) };
}
function expensesIn(sd: Seed, biz: Id, br: Id | "all", from: string, to: string) {
  const ids = brs(sd, biz, br);
  const es = sd.expenses.filter((e) => ids.includes(e.branchId) && inRange(e.at, from, to));
  const byCategory: Record<string, number> = {};
  for (const e of es) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  // Largest first, then by name (feature 03), so the JSON's order is the order the tool gives.
  const sorted = Object.fromEntries(Object.entries(byCategory).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
  return { from, to, total: es.reduce((t, e) => t + e.amount, 0), byCategory: sorted };
}
function supplierBalances(sd: Seed, biz: Id, br: Id | "all", asOf: string) {
  const ids = brs(sd, biz, br); const upTo = (iso: string) => dayOf(iso) <= asOf;
  const rows = sd.suppliers.filter((x) => x.businessId === biz).map((x) => {
    let b = sd.opening.supplierBalances.filter((o) => o.supplierId === x.id && ids.includes(o.branchId)).reduce((t, o) => t + o.amount, 0);
    for (const u of sd.purchases) if (u.supplierId === x.id && ids.includes(u.branchId) && upTo(u.at)) b += u.lines.reduce((t, l) => t + l.quantity * l.unitCost, 0) - (u.payment?.amount ?? 0);
    for (const p of sd.supplierPayments) if (p.supplierId === x.id && ids.includes(p.branchId) && upTo(p.at)) b -= p.amount;
    if (b < 0) fail(`supplier ${x.id} below zero`);
    return { supplierId: x.id, name: x.name, balance: b };
  }).filter((r) => r.balance > 0);
  return { asOf, totalOwed: rows.reduce((t, r) => t + r.balance, 0), suppliers: rows };
}

// Cross-checks: the books agree with themselves.
const periods = { today: [DEMO_TODAY, DEMO_TODAY], thisMonth: ["2026-12-01", DEMO_TODAY], lastMonth: ["2026-11-01", "2026-11-30"] } as const;
const scopes = { adaeze: ["all", "br_ikeja", "br_lekki"], bola: ["all", "br_yaba"] } as const;
const out: Record<string, unknown> = { demoToday: DEMO_TODAY, periods };
for (const [slug, list] of Object.entries(scopes)) {
  const biz = businesses.find((b) => b.slug === slug)!.id;
  const per: Record<string, unknown> = {};
  for (const br of list) {
    const key = br === "all" ? "all" : br;
    per[key] = {
      sales: Object.fromEntries(Object.entries(periods).map(([pk, [f, t]]) => [pk, salesSummary(seed, biz, br, f, t)])),
      profitAndLoss: Object.fromEntries(Object.entries(periods).map(([pk, [f, t]]) => [pk, profit(seed, biz, br, f, t)])),
      expenses: Object.fromEntries(Object.entries(periods).map(([pk, [f, t]]) => [pk, expensesIn(seed, biz, br, f, t)])),
      moneyToday: moneyPosition(seed, biz, br, DEMO_TODAY),
      customersToday: customerBalances(seed, biz, br, DEMO_TODAY),
      suppliersToday: supplierBalances(seed, biz, br, DEMO_TODAY),
      stockNow: stockLevels(seed, biz, br),
    };
  }
  // All branches = the sum of the branches, for every figure.
  const branchKeys = list.filter((b) => b !== "all");
  const all = per.all as Record<string, any>;
  const sumOf = (f: (x: any) => number) => branchKeys.reduce((t, b) => t + f(per[b]), 0);
  const checks: [string, number, number][] = [
    ["gross sales this month", all.sales.thisMonth.grossSales, sumOf((x) => x.sales.thisMonth.grossSales)],
    ["net profit last month", all.profitAndLoss.lastMonth.netProfit, sumOf((x) => x.profitAndLoss.lastMonth.netProfit)],
    ["money today", all.moneyToday.total, sumOf((x) => x.moneyToday.total)],
    ["customers owe today", all.customersToday.totalOwed, sumOf((x) => x.customersToday.totalOwed)],
    ["stock value", all.stockNow.valueAtCost, sumOf((x) => x.stockNow.valueAtCost)],
  ];
  for (const [name, a, b] of checks) if (a !== b) fail(`${slug}: ${name}, all ${a} is not the sum of branches ${b}`);
  out[slug] = per;
}
const a = out.adaeze as Record<string, any>;
if (a.br_ikeja.sales.today.grossSales !== N(812000)) fail(`Ikeja today is ${a.br_ikeja.sales.today.grossSales}, not 812,000`);
if (a.br_lekki.sales.today.grossSales !== N(436500)) fail(`Lekki today is ${a.br_lekki.sales.today.grossSales}, not 436,500`);
if (a.all.sales.today.netSales !== N(1248500)) fail("today is not 1,248,500 net");
// Every stock level is a real count: never below zero.
for (const br of ["br_ikeja", "br_lekki"]) for (const r of a[br].stockNow.products) if (r.quantity < 0) fail(`negative stock ${r.name} ${br}`);
writeFileSync(join(KIT, "specs", "expected-answers.json"), JSON.stringify(out, null, 1) + "\n");

// ── The human-readable figures ──────────────────────────────────────────────
const naira = (kobo: number) => "₦" + (kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: kobo % 100 ? 2 : 0, maximumFractionDigits: 2 });
const L: string[] = [];
L.push("# Expected answers", "", "Generated by `tools/generate-seed.ts` from `data/seed.json` with its own reference implementation of",
  "`domain/accounting.md`. Do not edit by hand. Machine-readable copy: `specs/expected-answers.json` (amounts in kobo).", "",
  `Business date ("today"): **${DEMO_TODAY}** (Africa/Lagos). This month: 2026-12-01 to ${DEMO_TODAY}. Last month: 2026-11-01 to 2026-11-30.`, "");
for (const [slug, list] of Object.entries(scopes)) {
  const name = businesses.find((b) => b.slug === slug)!.name;
  L.push(`## ${name}`, "");
  for (const br of list) {
    const x = (out[slug] as any)[br];
    const label = br === "all" ? "All branches" : branches.find((b) => b.id === br)!.name;
    L.push(`### ${label}`, "", "| Figure | Today | This month | Last month |", "|---|---|---|---|");
    const row = (lbl: string, f: (p: string) => string) => L.push(`| ${lbl} | ${f("today")} | ${f("thisMonth")} | ${f("lastMonth")} |`);
    row("Sales (count)", (p) => String(x.sales[p].salesCount));
    row("Gross sales", (p) => naira(x.sales[p].grossSales));
    row("Voided (count)", (p) => String(x.sales[p].voidedCount));
    row("Returns", (p) => `${naira(x.sales[p].returnsValue)} (${x.sales[p].returnsCount})`);
    row("Net sales", (p) => naira(x.sales[p].netSales));
    row("On account (credit given)", (p) => naira(x.sales[p].onAccount));
    row("Cost of goods sold", (p) => naira(x.profitAndLoss[p].costOfGoodsSold));
    row("Gross profit", (p) => naira(x.profitAndLoss[p].grossProfit));
    row("Stock written off", (p) => naira(x.profitAndLoss[p].stockWrittenOff));
    row("Expenses", (p) => naira(x.profitAndLoss[p].expenses));
    row("Net profit", (p) => naira(x.profitAndLoss[p].netProfit));
    L.push("", `Money held at the end of ${DEMO_TODAY}: till ${naira(x.moneyToday.cashInTill)}, bank ${naira(x.moneyToday.cashAtBank)}, total ${naira(x.moneyToday.total)}.`, "");
    L.push(`Customers owing: ${x.customersToday.customersOwing}, total ${naira(x.customersToday.totalOwed)}` +
      (x.customersToday.customers.length ? ` (${x.customersToday.customers.map((c: any) => `${c.name} ${naira(c.balance)}`).join("; ")})` : "") + ".", "");
    L.push(`Owed to suppliers: ${naira(x.suppliersToday.totalOwed)}` +
      (x.suppliersToday.suppliers.length ? ` (${x.suppliersToday.suppliers.map((c: any) => `${c.name} ${naira(c.balance)}`).join("; ")})` : "") + ".", "");
    L.push(`Stock now: ${x.stockNow.unitsInStock} units, worth ${naira(x.stockNow.valueAtCost)} at cost; at or below reorder level (${x.stockNow.lowCount}): ${x.stockNow.low.join(", ") || "none"}.`, "");
    const cats = (p: string) => Object.entries(x.expenses[p].byCategory).map(([c, v]) => `${c} ${naira(v as number)}`).join(", ") || "none";
    L.push(`Expenses by category, this month: ${cats("thisMonth")}. Last month: ${cats("lastMonth")}.`, "");
  }
}
writeFileSync(join(KIT, "specs", "expected-answers.md"), L.join("\n") + "\n");
console.log(`seed.json: ${sales.length} sales, ${returns.length} returns, ${purchases.length} purchases, ${expenses.length} expenses, ${transfers.length} bankings, ${customerPayments.length} customer payments, ${supplierPayments.length} supplier payments`);
console.log(`Adaeze today: Ikeja ${naira(a.br_ikeja.sales.today.grossSales)}, Lekki ${naira(a.br_lekki.sales.today.grossSales)}, all net ${naira(a.all.sales.today.netSales)}`);
console.log(`Adaeze money today: till ${naira(a.all.moneyToday.cashInTill)}, bank ${naira(a.all.moneyToday.cashAtBank)}`);
console.log(`Low stock (all): ${a.all.stockNow.low.join(", ")}`);
console.log("All checks passed.");
