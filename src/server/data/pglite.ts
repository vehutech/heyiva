// An in-process Postgres for tests and offline runs (DATABASE_URL=pglite). Dev dependency only.
import { PGlite } from "@electric-sql/pglite";
import seed from "../../../data/seed.json";
import type { Db } from "./db";
import { loadSeed } from "./load";
import type { Seed } from "./types";

export function pgliteDb(pg: PGlite): Db {
  return {
    query: async <T,>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
    transaction: async (statements) => {
      await pg.transaction(async (tx) => {
        for (const s of statements) await tx.query(s.text, s.params ?? []);
      });
    },
  };
}

/** A fresh in-memory database with the schema and the seed loaded. */
export async function seededPglite(): Promise<Db> {
  const database = pgliteDb(new PGlite());
  await loadSeed(database, seed as Seed);
  return database;
}
