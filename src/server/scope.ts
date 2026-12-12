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

const joinAnd = (names: string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** The refusal for a branch the person cannot see (domain/permissions.md). `requested` is as written, trimmed. */
export const branchRefusal = (person: Person, requested: string) =>
  `You can only see ${joinAnd(person.branches.map((b) => b.name))}. ${requested} is not one of them.`;

function scopeOf(person: Person, branches: Person["branches"]): Scope {
  const label =
    person.businessBranchCount === 1
      ? person.businessName
      : branches.length > 1
        ? `All branches (${joinAnd(branches.map((b) => b.name))})`
        : branches[0].name;
  return { businessId: person.businessId, branchIds: branches.map((b) => b.id), label };
}

/** Requested branch (or the working branch) → a Scope of the person's own branches, or the refusal text. */
export function resolveScope(person: Person, requested: string | undefined, workingIn: string): Scope | { refusal: string } {
  const name = (requested ?? "").trim() || workingIn.trim();
  if (name.toLowerCase() === "all") return scopeOf(person, person.branches);
  const branch = person.branches.find((b) => b.name.toLowerCase() === name.toLowerCase());
  return branch ? scopeOf(person, [branch]) : { refusal: branchRefusal(person, name) };
}

/** What the person may choose as Working in: "all" first when they have several branches, then each branch's name. */
export const workingInChoices = (person: Person): string[] => [
  ...(person.branches.length > 1 ? ["all"] : []),
  ...person.branches.map((b) => b.name),
];
