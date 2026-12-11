// One-off (Dec 2026): gives every project a slug, so its URL reads /projetos/festival-de-inverno.
// Run BEFORE `npx drizzle-kit push` and before deploying the code that reads projects.slug:
//   npx tsx scripts/migrate-project-slugs.ts
// It adds the column, fills it, then makes it NOT NULL + unique per owner, the same as db/schema.ts,
// so the push afterwards finds nothing to change. Safe to run twice.
import "dotenv/config";

import { eq, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { projects } from "../db/schema";
import { uniqueProjectSlug } from "../lib/slug";

async function main() {
  await db.execute(sql`ALTER TABLE projects ADD COLUMN IF NOT EXISTS slug text`);

  const rows = await db
    .select({ id: projects.id, ownerUserId: projects.ownerUserId, name: projects.name, slug: projects.slug })
    .from(projects)
    .orderBy(projects.createdAt);

  // Slugs already set are kept; the older project of two with the same name gets the plain slug
  const takenByOwner = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.slug) continue;
    const taken = takenByOwner.get(row.ownerUserId) ?? new Set<string>();
    taken.add(row.slug);
    takenByOwner.set(row.ownerUserId, taken);
  }

  let filled = 0;
  for (const row of rows) {
    if (row.slug) continue;
    const taken = takenByOwner.get(row.ownerUserId) ?? new Set<string>();
    const slug = uniqueProjectSlug(row.name, taken);
    taken.add(slug);
    takenByOwner.set(row.ownerUserId, taken);
    await db.update(projects).set({ slug }).where(eq(projects.id, row.id));
    filled++;
  }

  const [{ missing }] = await db
    .select({ missing: sql<number>`count(*)::int` })
    .from(projects)
    .where(isNull(projects.slug));
  if (missing > 0) throw new Error(`${missing} project(s) still without a slug; nothing was locked.`);

  await db.execute(sql`ALTER TABLE projects ALTER COLUMN slug SET NOT NULL`);
  await db.execute(
    sql`CREATE UNIQUE INDEX IF NOT EXISTS projects_owner_user_id_slug_idx ON projects (owner_user_id, slug)`
  );

  console.log(`Filled ${filled} slug(s) out of ${rows.length} project(s). Column is NOT NULL and unique per owner.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
