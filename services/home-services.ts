import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { MERCH_TIMEZONE } from "@/lib/merch";

export type HomeStats = {
  templates: number;
  cadastros: number;
  projects: number | null; // null = no projects:use permission
  merchToday: { count: number; revenue: number } | null; // null = no merch:sell permission
  bordero: number | null; // performances; null = no bordero:manage permission
};

/**
 * Every number on the home page in ONE round trip (each Neon query costs ~100 ms).
 * Merch and project figures are only queried when the caller holds the permission.
 */
export async function getHomeStats(
  userId: string,
  include: { projects: boolean; merch: boolean; bordero: boolean }
): Promise<HomeStats> {
  const sameDay = sql`(created_at at time zone ${MERCH_TIMEZONE})::date = (now() at time zone ${MERCH_TIMEZONE})::date`;

  const result = await db.execute<{
    templates: number;
    cadastros: number;
    projects: number | null;
    merch_count: number | null;
    merch_revenue: number | null;
    bordero: number | null;
  }>(sql`
    select
      (select count(*)::int from templates where user_id = ${userId}) as templates,
      (select count(*)::int from document_generations where user_id = ${userId}) as cadastros,
      ${include.projects ? sql`(select count(*)::int from projects where owner_user_id = ${userId})` : sql`null`} as projects,
      ${include.merch ? sql`(select count(*)::int from merch_sales where ${sameDay})` : sql`null`} as merch_count,
      ${include.merch ? sql`(select coalesce(sum(price), 0)::float from merch_sales where ${sameDay})` : sql`null`} as merch_revenue,
      ${include.bordero ? sql`(select count(*)::int from bordero_performances)` : sql`null`} as bordero
  `);

  const row = result.rows[0];
  return {
    templates: row?.templates ?? 0,
    cadastros: row?.cadastros ?? 0,
    projects: include.projects ? (row?.projects ?? 0) : null,
    merchToday: include.merch ? { count: row?.merch_count ?? 0, revenue: row?.merch_revenue ?? 0 } : null,
    bordero: include.bordero ? (row?.bordero ?? 0) : null,
  };
}
