"use server";

import * as Sentry from "@sentry/nextjs";
import { eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { borderoPerformances, borderoShows } from "@/db/schema";
import { can } from "@/lib/authz";
import { redactedError } from "@/lib/sentry-scrub";
import {
  parseBorderoPaste,
  performanceIdentity,
  performanceSchema,
  type PerformanceInput,
} from "@/lib/bordero";

type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };

/** Message is safe to show to the person. */
class BorderoError extends Error {}

async function runBorderoAction<T>(name: string, action: () => Promise<T>): Promise<ActionResult<T>> {
  if (!(await can("bordero:manage"))) {
    return { ok: false, error: "Você não tem acesso a isso." };
  }

  try {
    const data = await action();
    revalidatePath("/bordero", "layout");
    revalidatePath("/");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof BorderoError) {
      return { ok: false, error: error.message };
    }
    const report = redactedError("bordero", name, error);
    Sentry.captureException(report, { tags: { action: `bordero.${name}`, module: "bordero" } });
    console.error(report.message);
    return { ok: false, error: "Não foi possível salvar. Tente de novo." };
  }
}

function requireUuid(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9a-f-]{36}$/i.test(value)) throw new BorderoError("Registro não encontrado.");
  return value;
}

function validatePerformance(input: unknown): PerformanceInput {
  const parsed = performanceSchema.safeParse(input);
  if (!parsed.success) throw new BorderoError(parsed.error.issues[0]?.message ?? "Confira os campos.");
  return parsed.data;
}

/** Show id for each name (case-insensitive), creating the missing ones. */
async function ensureShows(names: string[]): Promise<Map<string, string>> {
  const unique = [...new Map(names.map((name) => [name.trim().toLowerCase(), name.trim()])).values()];
  if (unique.length === 0) return new Map();

  await db
    .insert(borderoShows)
    .values(unique.map((name) => ({ name })))
    .onConflictDoNothing();

  const rows = await db
    .select({ id: borderoShows.id, name: borderoShows.name })
    .from(borderoShows)
    .where(inArray(sql`lower(${borderoShows.name})`, unique.map((name) => name.toLowerCase())));
  return new Map(rows.map((row) => [row.name.toLowerCase(), row.id]));
}

function toRow(input: PerformanceInput, showId: string) {
  const { showName: _showName, ...fields } = input;
  void _showName;
  return { ...fields, showId };
}

/* ---------- Performances ---------- */

export async function savePerformanceAction(
  performanceId: string | null,
  input: PerformanceInput
): Promise<ActionResult<{ id: string }>> {
  return runBorderoAction("savePerformance", async () => {
    const value = validatePerformance(input);
    const showId = (await ensureShows([value.showName])).get(value.showName.toLowerCase());
    if (!showId) throw new Error("show not created");

    if (performanceId) {
      const [row] = await db
        .update(borderoPerformances)
        .set({ ...toRow(value, showId), updatedAt: new Date() })
        .where(eq(borderoPerformances.id, requireUuid(performanceId)))
        .returning({ id: borderoPerformances.id });
      if (!row) throw new BorderoError("Essa apresentação foi excluída.");
      return row;
    }

    const [row] = await db
      .insert(borderoPerformances)
      .values(toRow(value, showId))
      .returning({ id: borderoPerformances.id });
    return row;
  });
}

export async function deletePerformanceAction(performanceId: string): Promise<ActionResult> {
  return runBorderoAction("deletePerformance", async () => {
    await db.delete(borderoPerformances).where(eq(borderoPerformances.id, requireUuid(performanceId)));
    return null;
  });
}

/* ---------- Shows ---------- */

export async function renameShowAction(showId: string, name: string): Promise<ActionResult> {
  return runBorderoAction("renameShow", async () => {
    const trimmed = typeof name === "string" ? name.trim() : "";
    if (!trimmed || trimmed.length > 200) throw new BorderoError("Nome inválido.");
    try {
      await db.update(borderoShows).set({ name: trimmed }).where(eq(borderoShows.id, requireUuid(showId)));
    } catch (error) {
      if (String((error as { cause?: { code?: string } })?.cause?.code ?? "") === "23505" || /unique/i.test(String(error))) {
        throw new BorderoError("Já existe um espetáculo com esse nome.");
      }
      throw error;
    }
    return null;
  });
}

export async function deleteShowAction(showId: string): Promise<ActionResult> {
  return runBorderoAction("deleteShow", async () => {
    const id = requireUuid(showId);
    const [used] = await db
      .select({ id: borderoPerformances.id })
      .from(borderoPerformances)
      .where(eq(borderoPerformances.showId, id))
      .limit(1);
    if (used) throw new BorderoError("Esse espetáculo tem apresentações. Exclua-as antes.");
    await db.delete(borderoShows).where(eq(borderoShows.id, id));
    return null;
  });
}

/* ---------- Import ---------- */

const INSERT_CHUNK = 300;

/**
 * Imports cells pasted from the old spreadsheet. The text is parsed again here (the browser
 * preview is never trusted); nothing is written if any row has an error. Rows that already
 * exist (same show, date, time and venue) are skipped, so pasting twice is harmless.
 */
export async function importBorderoAction(text: string): Promise<ActionResult<{ imported: number; skipped: number }>> {
  return runBorderoAction("import", async () => {
    if (typeof text !== "string") throw new BorderoError("Nada para importar.");
    const parsed = parseBorderoPaste(text);
    if (parsed.errors.length) {
      throw new BorderoError(`Há ${parsed.errors.length} linha(s) com erro. Corrija e cole de novo.`);
    }
    if (parsed.rows.length === 0) throw new BorderoError("Nenhuma linha para importar.");

    const showIds = await ensureShows(parsed.rows.map((row) => row.showName));

    const existing = await db
      .select({
        showName: borderoShows.name,
        date: borderoPerformances.date,
        time: borderoPerformances.time,
        venue: borderoPerformances.venue,
      })
      .from(borderoPerformances)
      .innerJoin(borderoShows, eq(borderoShows.id, borderoPerformances.showId))
      .where(inArray(borderoPerformances.showId, [...showIds.values()]));
    const seen = new Set(existing.map(performanceIdentity));

    const toInsert = parsed.rows
      .filter((row) => !seen.has(performanceIdentity(row)))
      .map(({ line: _line, ...row }) => {
        void _line;
        const showId = showIds.get(row.showName.toLowerCase());
        if (!showId) throw new Error("show not created");
        return toRow(row, showId);
      });

    // One batch = one transaction: a failure in any chunk writes nothing, so pasting again is safe
    const inserts = [];
    for (let start = 0; start < toInsert.length; start += INSERT_CHUNK) {
      inserts.push(db.insert(borderoPerformances).values(toInsert.slice(start, start + INSERT_CHUNK)));
    }
    const [first, ...rest] = inserts;
    if (first) await db.batch([first, ...rest]);

    return { imported: toInsert.length, skipped: parsed.rows.length - toInsert.length };
  });
}
