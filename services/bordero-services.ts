import "server-only";

import { asc, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { borderoPerformances, borderoShows } from "@/db/schema";
import type { BorderoPerformance, BorderoShow } from "@/lib/bordero";

/* Callers must check bordero:manage first (the /bordero layout and every action do). */

type PerformanceRow = typeof borderoPerformances.$inferSelect;

function toPerformance(row: PerformanceRow, showName: string): BorderoPerformance {
  return {
    id: row.id,
    showId: row.showId,
    showName,
    date: row.date,
    time: row.time,
    city: row.city,
    venue: row.venue,
    kind: row.kind,
    event: row.event,
    conditions: row.conditions,
    freeCount: row.freeCount,
    pqpCount: row.pqpCount,
    pqpAmount: row.pqpAmount,
    fullCount: row.fullCount,
    fullPrice: row.fullPrice,
    halfCount: row.halfCount,
    halfPrice: row.halfPrice,
    guestCount: row.guestCount,
    venueShare: row.venueShare,
    expenses: row.expenses,
    fee: row.fee,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The whole history (a few hundred rows): every screen filters and totals it in memory. */
export async function getBorderoData(): Promise<{ shows: BorderoShow[]; performances: BorderoPerformance[] }> {
  const [shows, rows] = await Promise.all([
    db
      .select({ id: borderoShows.id, name: borderoShows.name, performances: count(borderoPerformances.id) })
      .from(borderoShows)
      .leftJoin(borderoPerformances, eq(borderoPerformances.showId, borderoShows.id))
      .groupBy(borderoShows.id)
      .orderBy(asc(borderoShows.name)),
    db
      .select({ performance: borderoPerformances, showName: borderoShows.name })
      .from(borderoPerformances)
      .innerJoin(borderoShows, eq(borderoShows.id, borderoPerformances.showId))
      .orderBy(asc(borderoPerformances.date), asc(borderoPerformances.createdAt)),
  ]);

  return {
    shows,
    performances: rows.map((row) => toPerformance(row.performance, row.showName)),
  };
}

export async function getBorderoPerformance(id: string): Promise<BorderoPerformance | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db
    .select({ performance: borderoPerformances, showName: borderoShows.name })
    .from(borderoPerformances)
    .innerJoin(borderoShows, eq(borderoShows.id, borderoPerformances.showId))
    .where(eq(borderoPerformances.id, id));
  return row ? toPerformance(row.performance, row.showName) : null;
}
