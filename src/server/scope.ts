import "server-only";
import type { Role } from "./data/types";

/** Who is asking, from the signed session only (feature 01). */
export type Person = {
  userId: string;
  name: string;
  role: Role;
  businessId: string;
  businessName: string;
  branches: { id: string; name: string }[];
  businessBranchCount: number; // how many branches the whole business has (Tunde has one of Adaeze Stores' two)
};

/** Which branches of one business a question covers (feature 01). The only way a service learns a business id. */
export type Scope = { businessId: string; branchIds: string[]; label: string };
