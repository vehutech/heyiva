// Words about people shared by server and browser.

export type Role = "owner" | "manager" | "sales";

export const ROLE_LABELS: Record<Role, string> = { owner: "Owner", manager: "Manager", sales: "Sales" };

export const ALL_BRANCHES = "All branches";

/** "Ikeja", "Ikeja and Lekki", "A, B and C". */
export const joinAnd = (names: readonly string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
