import "server-only";

export type AuditEntry = {
  at: string; // real clock time of the entry
  businessDate: string; // DEMO_TODAY
  userId: string;
  businessId: string;
  action: "question" | "draft.confirm" | "draft.discard";
  scope: string; // Working in, or the draft's branch
  detail: Record<string, unknown>;
  outcome: string;
};

// ponytail: in-memory and capped (like drafts, decision 0002); a real store when audit must survive restarts.
const MAX_ENTRIES = 1000;
const entries: AuditEntry[] = [];

/** Record who did what, in which business and scope, and the outcome: in memory and one JSON line in the server log. */
export function audit(entry: Omit<AuditEntry, "at">): AuditEntry {
  const full = { at: new Date().toISOString(), ...entry };
  entries.push(full);
  if (entries.length > MAX_ENTRIES) entries.shift();
  console.log(JSON.stringify({ audit: full }));
  return full;
}

export const auditEntries = (): readonly AuditEntry[] => entries;
