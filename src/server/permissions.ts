import "server-only";
import type { Role } from "./data/types";

export type Permission =
  | "reports.sales"
  | "reports.stock"
  | "reports.customers"
  | "reports.profit"
  | "reports.money"
  | "reports.expenses"
  | "drafts.stock_in";

// domain/permissions.md, the roles table.
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: ["reports.sales", "reports.stock", "reports.customers", "reports.profit", "reports.money", "reports.expenses", "drafts.stock_in"],
  manager: ["reports.sales", "reports.stock", "reports.customers", "reports.profit", "reports.money", "reports.expenses", "drafts.stock_in"],
  sales: ["reports.sales", "reports.stock", "reports.customers"],
};

export const can = (role: Role, permission: Permission) => ROLE_PERMISSIONS[role].includes(permission);

export const reportRefusal = (report: string) =>
  `You do not have permission to see the ${report}. Ask the owner to give you access.`;

export const STOCK_IN_REFUSAL = "You do not have permission to add stock. Ask the owner or a manager.";

export const otherBusinessRefusal = (businessName: string) => `I can only see your own business, ${businessName}.`;
