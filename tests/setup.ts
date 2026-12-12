// Every Vitest file runs against a fresh PGlite database: db/schema.sql and data/seed.json, loaded by the same loader
// as production (decision 0009). No network, no key.
import { beforeAll } from "vitest";
import { useDb } from "@/server/data/db";
import { seededPglite } from "@/server/data/pglite";

beforeAll(async () => {
  useDb(await seededPglite());
}, 60_000);
