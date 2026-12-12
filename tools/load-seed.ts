// pnpm db:load: apply db/schema.sql and load data/seed.json into DATABASE_URL, then verify every row (decision 0009).
// Run it before the push that needs the database. Safe to run twice.
import seed from "../data/seed.json";
import { NO_DATABASE, neonDb } from "../src/server/data/db";
import { loadSeed } from "../src/server/data/load";
import type { Seed } from "../src/server/data/types";

const url = process.env.DATABASE_URL;
if (!url || url === "pglite") {
  console.error(NO_DATABASE);
  process.exit(1);
}
const host = new URL(url).host;
console.log(`Loading the schema and data/seed.json into ${host} ...`);
loadSeed(neonDb(url), seed as Seed)
  .then((report) => {
    for (const r of report) console.log(`  ${r.table.padEnd(27)} ${String(r.found).padStart(4)} of ${r.expected}`);
    console.log("Every row of data/seed.json is in the database.");
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
