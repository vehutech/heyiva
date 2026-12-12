// pnpm db:reset-drafts: undo every confirmed draft, so the demo figures are the seed's again (milk in Ikeja 11).
// Removes only what drafts created (purchases with id pur_drf_*, and the drafts themselves); seed rows are never touched.
import { NO_DATABASE, neonDb } from "../src/server/data/db";

const url = process.env.DATABASE_URL;
if (!url || url === "pglite") {
  console.error(NO_DATABASE);
  process.exit(1);
}
const database = neonDb(url);
(async () => {
  const [before] = await database.query<{ drafts: number; purchases: number }>(
    "SELECT (SELECT count(*)::int FROM drafts) AS drafts, (SELECT count(*)::int FROM purchases WHERE id LIKE 'pur_drf_%') AS purchases",
  );
  await database.transaction([
    { text: "DELETE FROM purchase_lines WHERE purchase_id LIKE 'pur_drf_%'" },
    { text: "DELETE FROM purchases WHERE id LIKE 'pur_drf_%'" },
    { text: "DELETE FROM drafts" },
  ]);
  const [after] = await database.query<{ drafts: number; purchases: number; seed: number }>(
    "SELECT (SELECT count(*)::int FROM drafts) AS drafts, (SELECT count(*)::int FROM purchases WHERE id LIKE 'pur_drf_%') AS purchases, (SELECT count(*)::int FROM purchases) AS seed",
  );
  console.log(`Removed ${before.drafts} drafts and ${before.purchases} purchases they recorded. Left: ${after.drafts} drafts, ${after.purchases} draft purchases, ${after.seed} seed purchases.`);
})().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
