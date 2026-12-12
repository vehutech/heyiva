import "server-only";
import { db } from "./data/db";

export type AuditEntry = {
  businessDate: string; // DEMO_TODAY
  userId: string;
  businessId: string;
  action: "question" | "draft.confirm" | "draft.discard";
  scope: string; // Working in, or the draft's branch
  detail: Record<string, unknown>;
  outcome: string;
};

/** Record who did what, in which business and scope, and the outcome: a row in audit_log and one JSON line in the log. */
export async function audit(entry: AuditEntry): Promise<void> {
  console.log(JSON.stringify({ audit: { at: new Date().toISOString(), ...entry } }));
  try {
    await (await db()).query(
      "INSERT INTO audit_log (business_date, user_id, business_id, action, scope, detail, outcome) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)",
      [entry.businessDate, entry.userId, entry.businessId, entry.action, entry.scope, JSON.stringify(entry.detail), entry.outcome],
    );
  } catch (cause) {
    // The answer has already been given; losing the row must not lose the answer. The log line above keeps it.
    console.error("The audit entry could not be written to the database", cause);
  }
}
