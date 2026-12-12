// The one database client (decision 0009). No "server-only" import: tools/load-seed.ts uses it from the command line.
// Never imported by a client component.
import { neon } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type Row = Record<string, unknown>;
export type Statement = { text: string; params?: unknown[] };
export type Db = {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs every statement in one transaction: all or nothing. */
  transaction(statements: Statement[]): Promise<void>;
};

export const NO_DATABASE = "The records are not connected: the server has no DATABASE_URL. Add it and restart.";
export const RECORDS_DOWN = "Iva could not open your records just now. Try again in a minute.";

/** The sentence a person sees when the database fails; the cause goes to the server log. */
export function recordsError(cause: unknown): string {
  console.error("The records could not be read", cause);
  return cause instanceof Error && cause.message === NO_DATABASE ? NO_DATABASE : RECORDS_DOWN;
}

/** db/schema.sql as single statements (Neon's HTTP driver runs one statement per query). */
export function schemaStatements(): Statement[] {
  const sql = readFileSync(join(process.cwd(), "db", "schema.sql"), "utf8");
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*$/m)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ text }));
}

export function neonDb(url: string): Db {
  const sql = neon(url);
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[],
    transaction: async (statements) => {
      await sql.transaction(statements.map((s) => sql.query(s.text, s.params ?? [])));
    },
  };
}

let current: Promise<Db> | null = null;

/**
 * The database for this process: set by tests, else from DATABASE_URL ("pglite" = in-memory, loaded from the seed).
 * `pnpm dev` with no DATABASE_URL uses pglite, so a fresh clone runs with no setup; production requires the URL.
 */
export function db(): Promise<Db> {
  if (current) return current;
  const url = process.env.DATABASE_URL || (process.env.NODE_ENV === "development" ? "pglite" : "");
  if (!url) throw new Error(NO_DATABASE);
  current =
    url === "pglite"
      ? import("./pglite").then(({ seededPglite }) => seededPglite())
      : Promise.resolve(neonDb(url));
  current.catch(() => {
    current = null; // let the next request try again
  });
  return current;
}

/** Tests choose their database. */
export function useDb(next: Db | null): void {
  current = next ? Promise.resolve(next) : null;
}
