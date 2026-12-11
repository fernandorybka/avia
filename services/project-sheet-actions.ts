"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { documentGenerations, projectFiles, projectGoals, projectLinks, projectMilestones, projects } from "@/db/schema";
import { encryptBuffer, encryptFieldValue } from "@/lib/field-encryption";
import { parseAmountToCents } from "@/lib/money";
import { isIsoDate } from "@/lib/project-deadlines";
import { fileTooLargeMessage, MAX_PROJECT_FILE_BYTES } from "@/lib/project-files";
import { MAX_GOAL_LENGTH, splitGoals } from "@/lib/project-goals";
import { requireOwnedProject } from "@/lib/project-guard";
import { MAX_AMOUNT_CENTS } from "@/lib/projects";
import { makeR2Pointer, uploadProjectFileToR2 } from "@/lib/r2";
import { sanitizeTags } from "@/lib/sanitize";
import { deleteProjectR2Files } from "@/services/project-files";
import { ProjectError, requireId, requireText, runProjectAction, type ActionResult } from "@/services/project-action-runner";

/*
 * Writes of a project's Ficha. Every one starts at requireOwnedProject and scopes its
 * query to that project. The home page lists deadlines, so changes to them refresh it too.
 */

const MAX_TAGS_PER_PROJECT = 30;
const MAX_GOALS_PER_PROJECT = 200;
const MAX_FILES_PER_PROJECT = 100;
const MAX_LINKS_PER_PROJECT = 100;

function optionalText(value: unknown, label: string, maxLength: number): string | null {
  const text = typeof value === "string" ? value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim() : "";
  if (!text) return null;
  if (text.length > maxLength) throw new ProjectError(`${label} muito longo.`);
  return text;
}

function optionalDate(value: unknown): string | null {
  if (value === null || value === "") return null;
  if (!isIsoDate(value)) throw new ProjectError("Data inválida.");
  return value;
}

function requireDate(value: unknown): string {
  if (!isIsoDate(value)) throw new ProjectError("Escolha a data.");
  return value;
}

function optionalUrl(value: unknown): string | null {
  const text = optionalText(value, "Link", 2000);
  if (!text) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    return url.toString();
  } catch {
    throw new ProjectError("Link inválido. Cole o endereço completo, como https://…");
  }
}

function requireUrl(value: unknown): string {
  const url = optionalUrl(value);
  if (!url) throw new ProjectError("Cole o endereço do link.");
  return url;
}

function optionalYear(value: unknown): number | null {
  const text = optionalText(value, "Ano", 4);
  if (!text) return null;
  const year = Number(text);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw new ProjectError("Ano inválido.");
  return year;
}

function optionalAmount(value: unknown): string | null {
  const text = optionalText(value, "Valor", 30);
  if (!text) return null;
  const cents = parseAmountToCents(text);
  if (cents === null || cents < 0 || cents > MAX_AMOUNT_CENTS) throw new ProjectError("Valor inválido.");
  return encryptFieldValue(String(cents));
}

async function optionalProponent(value: unknown, ownerUserId: string): Promise<string | null> {
  if (value === null || value === "") return null;
  const id = requireId(value);
  const [person] = await db
    .select({ id: documentGenerations.id })
    .from(documentGenerations)
    .where(and(eq(documentGenerations.id, id), eq(documentGenerations.userId, ownerUserId)))
    .limit(1);
  if (!person) throw new ProjectError("Pessoa não encontrada.");
  return person.id;
}

export type ProjectDetailField =
  | "lawOrCall"
  | "year"
  | "identifier"
  | "approvedCents"
  | "callUrl"
  | "proponentGenerationId"
  | "notes"
  | "endDate";

/** Saves one field of the Ficha; an empty value clears it. */
export async function updateProjectDetailAction(projectId: string, field: ProjectDetailField, value: string | null): Promise<ActionResult> {
  return runProjectAction("updateProjectDetail", async () => {
    const { userId, project } = await requireOwnedProject(projectId);

    let update: Partial<typeof projects.$inferInsert>;
    switch (field) {
      case "lawOrCall":
        update = { lawOrCall: optionalText(value, "Lei/edital", 150) };
        break;
      case "year":
        update = { year: optionalYear(value) };
        break;
      case "identifier":
        update = { identifier: optionalText(value, "Identificador", 100) };
        break;
      case "approvedCents":
        update = { approvedCents: optionalAmount(value) };
        break;
      case "callUrl":
        update = { callUrl: optionalUrl(value) };
        break;
      case "proponentGenerationId":
        update = { proponentGenerationId: await optionalProponent(value, userId) };
        break;
      case "notes": {
        const notes = optionalText(value, "Observações", 5000);
        update = { notes: notes === null ? null : encryptFieldValue(notes) };
        break;
      }
      case "endDate":
        update = { endDate: optionalDate(value) };
        revalidatePath("/");
        break;
      default:
        throw new ProjectError("Campo inválido.");
    }

    await db.update(projects).set(update).where(eq(projects.id, project.id));
    return null;
  });
}

export async function updateProjectTagsAction(projectId: string, tags: string[]): Promise<ActionResult> {
  return runProjectAction("updateProjectTags", async () => {
    const { project } = await requireOwnedProject(projectId);
    if (!Array.isArray(tags)) throw new ProjectError("Etiquetas inválidas.");
    const cleanTags = sanitizeTags(tags.filter((tag): tag is string => typeof tag === "string"));
    if (cleanTags.length > MAX_TAGS_PER_PROJECT) {
      throw new ProjectError(`Um projeto pode ter no máximo ${MAX_TAGS_PER_PROJECT} etiquetas.`);
    }
    await db.update(projects).set({ tags: cleanTags }).where(eq(projects.id, project.id));
    return null;
  });
}

/* ---------- Marcos ---------- */

export async function addMilestoneAction(projectId: string, rawName: string, rawDate: string): Promise<ActionResult> {
  return runProjectAction("addMilestone", async () => {
    const { project } = await requireOwnedProject(projectId);
    await db.insert(projectMilestones).values({
      projectId: project.id,
      name: requireText(rawName, "Nome do marco", 120),
      date: requireDate(rawDate),
    });
    revalidatePath("/");
    return null;
  });
}

export async function updateMilestoneAction(
  projectId: string,
  milestoneId: string,
  change: { name?: string; date?: string }
): Promise<ActionResult> {
  return runProjectAction("updateMilestone", async () => {
    const { project } = await requireOwnedProject(projectId);
    const update: Partial<typeof projectMilestones.$inferInsert> = {};
    if (change.name !== undefined) update.name = requireText(change.name, "Nome do marco", 120);
    if (change.date !== undefined) update.date = requireDate(change.date);
    if (Object.keys(update).length === 0) return null;

    const updated = await db
      .update(projectMilestones)
      .set(update)
      .where(and(eq(projectMilestones.id, requireId(milestoneId)), eq(projectMilestones.projectId, project.id)))
      .returning({ id: projectMilestones.id });
    if (updated.length === 0) throw new ProjectError("Marco não encontrado.");
    revalidatePath("/");
    return null;
  });
}

export async function deleteMilestoneAction(projectId: string, milestoneId: string): Promise<ActionResult> {
  return runProjectAction("deleteMilestone", async () => {
    const { project } = await requireOwnedProject(projectId);
    await db
      .delete(projectMilestones)
      .where(and(eq(projectMilestones.id, requireId(milestoneId)), eq(projectMilestones.projectId, project.id)));
    revalidatePath("/");
    return null;
  });
}

/* ---------- Objetivos e metas ---------- */

/** One goal per line of `rawText` (list markers dropped), added in that order. */
export async function addGoalsAction(projectId: string, rawText: string): Promise<ActionResult<{ count: number }>> {
  return runProjectAction("addGoals", async () => {
    const { project } = await requireOwnedProject(projectId);
    const texts = splitGoals(typeof rawText === "string" ? rawText : "").map((text) =>
      requireText(text, "Objetivo ou meta", MAX_GOAL_LENGTH)
    );
    if (texts.length === 0) throw new ProjectError("Escreva ao menos um objetivo ou meta.");

    const existing = await db.$count(projectGoals, eq(projectGoals.projectId, project.id));
    if (existing + texts.length > MAX_GOALS_PER_PROJECT) {
      throw new ProjectError(`Um projeto pode ter no máximo ${MAX_GOALS_PER_PROJECT} objetivos e metas.`);
    }

    // The list is ordered by creation: a millisecond apart keeps the pasted order
    const base = Date.now();
    await db.insert(projectGoals).values(
      texts.map((text, index) => ({ projectId: project.id, text: encryptFieldValue(text), createdAt: new Date(base + index) }))
    );
    return { count: texts.length };
  });
}

export async function updateGoalAction(
  projectId: string,
  goalId: string,
  change: { text?: string; done?: boolean }
): Promise<ActionResult> {
  return runProjectAction("updateGoal", async () => {
    const { project } = await requireOwnedProject(projectId);
    const update: Partial<typeof projectGoals.$inferInsert> = {};
    if (change.text !== undefined) update.text = encryptFieldValue(requireText(change.text, "Objetivo ou meta", MAX_GOAL_LENGTH));
    if (change.done !== undefined) update.doneAt = change.done ? new Date() : null;
    if (Object.keys(update).length === 0) return null;

    const updated = await db
      .update(projectGoals)
      .set(update)
      .where(and(eq(projectGoals.id, requireId(goalId)), eq(projectGoals.projectId, project.id)))
      .returning({ id: projectGoals.id });
    if (updated.length === 0) throw new ProjectError("Objetivo não encontrado.");
    return null;
  });
}

export async function deleteGoalAction(projectId: string, goalId: string): Promise<ActionResult> {
  return runProjectAction("deleteGoal", async () => {
    const { project } = await requireOwnedProject(projectId);
    await db.delete(projectGoals).where(and(eq(projectGoals.id, requireId(goalId)), eq(projectGoals.projectId, project.id)));
    return null;
  });
}

/* ---------- Arquivos ---------- */

/** Stores the file encrypted in R2, under the name the person gave it. */
export async function uploadProjectFileAction(projectId: string, formData: FormData): Promise<ActionResult> {
  return runProjectAction("uploadProjectFile", async () => {
    const { userId, project } = await requireOwnedProject(projectId);

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new ProjectError("Escolha um arquivo.");
    if (file.size > MAX_PROJECT_FILE_BYTES) throw new ProjectError(fileTooLargeMessage(file.size));
    const name = requireText(formData.get("name"), "Nome do arquivo", 150);

    const existing = await db.$count(projectFiles, eq(projectFiles.projectId, project.id));
    if (existing >= MAX_FILES_PER_PROJECT) throw new ProjectError(`Um projeto pode ter no máximo ${MAX_FILES_PER_PROJECT} arquivos.`);

    const buffer = Buffer.from(await file.arrayBuffer());
    const key = await uploadProjectFileToR2({ ownerUserId: userId, projectId: project.id, encryptedBuffer: encryptBuffer(buffer) });
    try {
      await db.insert(projectFiles).values({
        projectId: project.id,
        name: encryptFieldValue(name),
        originalFilename: encryptFieldValue(file.name.slice(0, 200) || "arquivo"),
        storageKey: makeR2Pointer(key),
        sizeBytes: buffer.length,
        contentType: file.type.slice(0, 100) || "application/octet-stream",
      });
    } catch (error) {
      await deleteProjectR2Files([makeR2Pointer(key)]);
      throw error;
    }
    return null;
  });
}

export async function renameProjectFileAction(projectId: string, fileId: string, rawName: string): Promise<ActionResult> {
  return runProjectAction("renameProjectFile", async () => {
    const { project } = await requireOwnedProject(projectId);
    const name = requireText(rawName, "Nome do arquivo", 150);
    const updated = await db
      .update(projectFiles)
      .set({ name: encryptFieldValue(name) })
      .where(and(eq(projectFiles.id, requireId(fileId)), eq(projectFiles.projectId, project.id)))
      .returning({ id: projectFiles.id });
    if (updated.length === 0) throw new ProjectError("Arquivo não encontrado.");
    return null;
  });
}

export async function deleteProjectFileAction(projectId: string, fileId: string): Promise<ActionResult> {
  return runProjectAction("deleteProjectFile", async () => {
    const { project } = await requireOwnedProject(projectId);
    const deleted = await db
      .delete(projectFiles)
      .where(and(eq(projectFiles.id, requireId(fileId)), eq(projectFiles.projectId, project.id)))
      .returning({ storageKey: projectFiles.storageKey });
    if (deleted.length === 0) throw new ProjectError("Esse arquivo já foi excluído.");
    await deleteProjectR2Files(deleted.map((row) => row.storageKey));
    return null;
  });
}

/* ---------- Links ---------- */

export async function addProjectLinkAction(projectId: string, rawLabel: string, rawUrl: string): Promise<ActionResult> {
  return runProjectAction("addProjectLink", async () => {
    const { project } = await requireOwnedProject(projectId);
    const url = requireUrl(rawUrl);
    // No name typed: the address itself, without the scheme, reads fine
    const label = optionalText(rawLabel, "Nome do link", 150) ?? url.replace(/^https?:\/\//, "").replace(/\/$/, "").slice(0, 150);

    const existing = await db.$count(projectLinks, eq(projectLinks.projectId, project.id));
    if (existing >= MAX_LINKS_PER_PROJECT) throw new ProjectError(`Um projeto pode ter no máximo ${MAX_LINKS_PER_PROJECT} links.`);
    await db.insert(projectLinks).values({ projectId: project.id, label: encryptFieldValue(label), url: encryptFieldValue(url) });
    return null;
  });
}

export async function updateProjectLinkAction(
  projectId: string,
  linkId: string,
  change: { label?: string; url?: string }
): Promise<ActionResult> {
  return runProjectAction("updateProjectLink", async () => {
    const { project } = await requireOwnedProject(projectId);
    const update: Partial<typeof projectLinks.$inferInsert> = {};
    if (change.label !== undefined) update.label = encryptFieldValue(requireText(change.label, "Nome do link", 150));
    if (change.url !== undefined) update.url = encryptFieldValue(requireUrl(change.url));
    if (Object.keys(update).length === 0) return null;

    const updated = await db
      .update(projectLinks)
      .set(update)
      .where(and(eq(projectLinks.id, requireId(linkId)), eq(projectLinks.projectId, project.id)))
      .returning({ id: projectLinks.id });
    if (updated.length === 0) throw new ProjectError("Link não encontrado.");
    return null;
  });
}

export async function deleteProjectLinkAction(projectId: string, linkId: string): Promise<ActionResult> {
  return runProjectAction("deleteProjectLink", async () => {
    const { project } = await requireOwnedProject(projectId);
    await db.delete(projectLinks).where(and(eq(projectLinks.id, requireId(linkId)), eq(projectLinks.projectId, project.id)));
    return null;
  });
}
