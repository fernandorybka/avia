"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq, and, asc, ne, sql } from "drizzle-orm";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import {
  templates,
  templatePlaceholders,
  documentGenerations,
  documentGenerationValues,
  cadastroGroupOrder,
  budgetItems,
} from "@/db/schema";
import { UserFacingError, type ActionResult } from "@/lib/action-result";
import { assertTemplateFormatting, parseDocxPlaceholders } from "@/lib/docx-utils";
import { sanitizeText, sanitizeRecord, sanitizeTags, isValidWildcardKey } from "@/lib/sanitize";
import {
  deleteTemplateFromR2,
  getR2KeyFromPointer,
  makeR2Pointer,
  uploadTemplateToR2,
} from "@/lib/r2";
import { decryptFieldValue, encryptFieldValue } from "@/lib/field-encryption";
import { normalizeGroupName } from "@/lib/cadastro-groups";
import { runAction } from "@/services/action-runner";
import { isProjectSlug } from "@/lib/slug";
import { ProjectAccessError, requireOwnedProject } from "@/lib/project-guard";
import { decryptCents, decryptOptional } from "@/services/project-services";
import type { ProjectFill } from "@/lib/field-kinds";

const SCOPE = "documents";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type GenerationValue = { id: string; generationId: string; fieldKey: string; fieldValue: string };

async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new UserFacingError("Sua sessão expirou. Entre de novo.");
  return userId;
}

function requireUuid(value: unknown, notFoundMessage: string): string {
  if (typeof value !== "string" || !UUID.test(value)) throw new UserFacingError(notFoundMessage);
  return value;
}

async function requireOwnedGeneration(rawGenerationId: unknown, userId: string): Promise<string> {
  const generationId = requireUuid(rawGenerationId, "Cadastro da pessoa não encontrado.");
  const [generation] = await db
    .select({ id: documentGenerations.id })
    .from(documentGenerations)
    .where(and(eq(documentGenerations.id, generationId), eq(documentGenerations.userId, userId)))
    .limit(1);
  if (!generation) throw new UserFacingError("Cadastro da pessoa não encontrado.");
  return generation.id;
}

function refreshCadastros(userId: string) {
  updateTag(`cadastros-${userId}`);
  revalidatePath("/pessoas");
}

/**
 * People are found by name when a document is generated, so two with the same name (case aside)
 * would be merged. `exceptId` lets a person keep their own name, e.g. to change only its case.
 */
async function assertPersonNameFree(userId: string, name: string, exceptId?: string): Promise<void> {
  const [clash] = await db
    .select({ id: documentGenerations.id })
    .from(documentGenerations)
    .where(and(
      eq(documentGenerations.userId, userId),
      sql`lower(${documentGenerations.name}) = lower(${name})`,
      exceptId ? sql`${documentGenerations.id} <> ${exceptId}` : undefined
    ))
    .limit(1);
  if (clash) throw new UserFacingError(`Já existe uma pessoa chamada "${name}".`);
}

/* ---------- Templates ---------- */

/** Redirects to the new template on success; returns the error otherwise. */
export async function uploadTemplateAction(formData: FormData): Promise<ActionResult> {
  let slug = "";
  let userId = "";

  const result = await runAction(SCOPE, "uploadTemplate", async () => {
    const file = formData.get("file");
    const rawName = formData.get("templateName") ?? formData.get("name");
    if (!(file instanceof File) || file.size === 0 || typeof rawName !== "string") {
      throw new UserFacingError("Nome e arquivo são obrigatórios.");
    }
    if (!file.name.toLowerCase().endsWith(".docx")) {
      throw new UserFacingError("Formato não suportado. Envie apenas arquivos .docx.");
    }

    const name = sanitizeText(rawName, 255);
    if (!name) throw new UserFacingError("O nome do modelo é inválido.");
    const tags = sanitizeTags(formData.getAll("tags").filter((tag): tag is string => typeof tag === "string"));

    userId = await requireUserId();

    const buffer = Buffer.from(await file.arrayBuffer());
    const { text, placeholders } = await parseDocxPlaceholders(buffer);
    await assertTemplateFormatting(buffer);

    const base = name.toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");
    slug = `${base || "modelo"}-${Math.random().toString(36).substring(2, 6)}`;

    const r2Key = await uploadTemplateToR2({
      userId,
      slug,
      originalFilename: file.name,
      buffer,
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    try {
      // Ids generated here so the template and its placeholders go in one batch (one transaction):
      // either both rows exist or neither does, and the R2 cleanup below never orphans a row.
      const templateId = randomUUID();
      const templateInsert = db.insert(templates).values({
        id: templateId,
        name,
        slug,
        userId,
        content: text,
        tags,
        storageUrl: makeR2Pointer(r2Key),
      });

      if (placeholders.length > 0) {
        await db.batch([
          templateInsert,
          db.insert(templatePlaceholders).values(
            placeholders.map(p => ({ templateId, placeholder: p.placeholder, fieldKey: p.fieldKey }))
          ),
        ]);
      } else {
        await templateInsert;
      }
    } catch (error) {
      try {
        await deleteTemplateFromR2(r2Key);
      } catch {
        console.error("[documents] could not delete a template file from R2 after a failed upload");
      }
      throw error;
    }
    return null;
  });

  if (!result.ok) return result;

  // Outside runAction: redirect() works by throwing
  updateTag(`templates-${userId}`);
  revalidatePath("/documentos");
  revalidatePath("/pessoas");
  revalidatePath("/projetos", "layout");
  // Sent from a project's Documentos tab: the new model's back link returns there
  const project = formData.get("projeto");
  const fromProject = typeof project === "string" && isProjectSlug(project) ? project : null;
  redirect(fromProject ? `/documentos/${slug}?projeto=${fromProject}` : `/documentos/${slug}`);
}

export async function deleteTemplateAction(templateId: string): Promise<ActionResult> {
  return runAction(SCOPE, "deleteTemplate", async () => {
    const userId = await requireUserId();
    const id = requireUuid(templateId, "Modelo não encontrado.");

    // Row first: a file left in R2 is harmless, a row pointing at a deleted file is not
    const [deleted] = await db
      .delete(templates)
      .where(and(eq(templates.id, id), eq(templates.userId, userId)))
      .returning({ storageUrl: templates.storageUrl });
    if (!deleted) throw new UserFacingError("Modelo não encontrado.");

    if (deleted.storageUrl) {
      try {
        await deleteTemplateFromR2(getR2KeyFromPointer(deleted.storageUrl));
      } catch {
        console.error("[documents] could not delete a template file from R2");
      }
    }

    updateTag(`templates-${userId}`);
    revalidatePath("/documentos");
    revalidatePath("/pessoas");
    revalidatePath("/projetos", "layout");
    return null;
  });
}

/* ---------- Cadastros ---------- */

export async function createGenerationAction(
  _templateId: string,
  rawGenerationName: string,
  values: Record<string, string>,
  shouldSave: Record<string, boolean>,
  rawGroupName: string | null = null,
  /** A person picked in the form whose name was changed there: renamed instead of creating a new one. */
  renameGenerationId: string | null = null
): Promise<ActionResult<{ generationId: string }>> {
  return runAction(SCOPE, "createGeneration", async () => {
    const userId = await requireUserId();

    const generationName = sanitizeText(rawGenerationName, 255);
    if (!generationName) throw new UserFacingError("O nome da pessoa é inválido.");
    if (!values || typeof values !== "object") throw new UserFacingError("Preencha os campos.");

    const sanitizedValues = sanitizeRecord(values);
    const groupName = normalizeGroupName(sanitizeText(rawGroupName ?? "", 255));

    let generation: typeof documentGenerations.$inferSelect;
    if (renameGenerationId) {
      const id = await requireOwnedGeneration(renameGenerationId, userId);
      await assertPersonNameFree(userId, generationName, id);
      [generation] = await db.update(documentGenerations)
        .set({ name: generationName, groupName })
        .where(eq(documentGenerations.id, id))
        .returning();
      // Other templates may have saved the name as Nome or nome: keep every spelling in step
      await db.update(documentGenerationValues)
        .set({ fieldValue: encryptFieldValue(generationName) })
        .where(and(eq(documentGenerationValues.generationId, id), sql`upper(${documentGenerationValues.fieldKey}) = 'NOME'`));
    } else {
      [generation] = await db
        .select()
        .from(documentGenerations)
        .where(and(eq(documentGenerations.userId, userId), eq(documentGenerations.name, generationName)))
        .limit(1);
    }

    if (!generation) {
      [generation] = await db.insert(documentGenerations).values({ name: generationName, groupName, userId }).returning();
    } else if (generation.groupName !== groupName) {
      await db.update(documentGenerations).set({ groupName }).where(eq(documentGenerations.id, generation.id));
    }

    await Promise.all(Object.entries(sanitizedValues).map(async ([fieldKey, fieldValue]) => {
      if (!shouldSave?.[fieldKey]) {
        await db.delete(documentGenerationValues).where(and(
          eq(documentGenerationValues.generationId, generation.id),
          eq(documentGenerationValues.fieldKey, fieldKey)
        ));
        return;
      }

      const encryptedFieldValue = encryptFieldValue(fieldValue);
      await db.insert(documentGenerationValues)
        .values({ generationId: generation.id, fieldKey, fieldValue: encryptedFieldValue })
        .onConflictDoUpdate({
          target: [documentGenerationValues.generationId, documentGenerationValues.fieldKey],
          set: { fieldValue: encryptedFieldValue }
        });
    }));

    refreshCadastros(userId);
    revalidatePath("/documentos/[slug]", "page");
    return { generationId: generation.id };
  });
}

export async function fetchGenerationValuesAction(generationId: string): Promise<ActionResult<GenerationValue[]>> {
  return runAction(SCOPE, "fetchGenerationValues", async () => {
    const userId = await requireUserId();
    const id = requireUuid(generationId, "Cadastro da pessoa não encontrado.");

    // Ownership check and values in one round trip (switching people in the form waits on this).
    // The left join gives one row with null values for a person who has none; no row means not theirs.
    const rows = await db
      .select({ value: documentGenerationValues })
      .from(documentGenerations)
      .leftJoin(documentGenerationValues, eq(documentGenerationValues.generationId, documentGenerations.id))
      .where(and(eq(documentGenerations.id, id), eq(documentGenerations.userId, userId)));
    if (rows.length === 0) throw new UserFacingError("Cadastro da pessoa não encontrado.");

    return rows.flatMap(({ value }) =>
      value
        ? [{
            id: value.id,
            generationId: value.generationId,
            fieldKey: value.fieldKey,
            fieldValue: decryptFieldValue(value.fieldValue),
          }]
        : []
    );
  });
}

export type CreatedPerson = {
  generation: { id: string; name: string; groupName: string | null; createdAt: Date };
  nameValue: GenerationValue;
};

/**
 * Creates a person straight from Pessoas, without generating a document. The name is also saved as
 * the NOME field, so the person fills ##NOME## like one saved from a generation would.
 */
export async function createPersonAction(
  rawName: string,
  rawGroupName: string | null = null
): Promise<ActionResult<CreatedPerson>> {
  return runAction(SCOPE, "createPerson", async () => {
    const userId = await requireUserId();

    const name = sanitizeText(rawName ?? "", 255);
    if (!name) throw new UserFacingError("Digite o nome da pessoa.");
    const groupName = normalizeGroupName(sanitizeText(rawGroupName ?? "", 255));

    await assertPersonNameFree(userId, name);

    const [generation] = await db
      .insert(documentGenerations)
      .values({ name, groupName, userId })
      .returning({
        id: documentGenerations.id,
        name: documentGenerations.name,
        groupName: documentGenerations.groupName,
        createdAt: documentGenerations.createdAt,
      });

    const [nameValue] = await db
      .insert(documentGenerationValues)
      .values({ generationId: generation.id, fieldKey: "NOME", fieldValue: encryptFieldValue(name) })
      .returning({ id: documentGenerationValues.id });

    refreshCadastros(userId);
    return {
      generation,
      nameValue: { id: nameValue.id, generationId: generation.id, fieldKey: "NOME", fieldValue: name },
    };
  });
}

/**
 * Renames a person: the name that identifies them and their NOME field change together, so the
 * lists, the document form and ##NOME## all show the new name.
 */
export async function renamePersonAction(
  generationId: string,
  rawName: string
): Promise<ActionResult<{ name: string; nameValues: GenerationValue[] }>> {
  return runAction(SCOPE, "renamePerson", async () => {
    const userId = await requireUserId();
    const id = await requireOwnedGeneration(generationId, userId);

    const name = sanitizeText(rawName ?? "", 255);
    if (!name) throw new UserFacingError("O nome não pode ficar vazio.");

    await assertPersonNameFree(userId, name, id);

    await db.update(documentGenerations).set({ name }).where(eq(documentGenerations.id, id));

    // Keep the NOME field in step, whatever case the template used for it (NOME, Nome, nome)
    const nameRows = await db
      .select({ id: documentGenerationValues.id, fieldKey: documentGenerationValues.fieldKey })
      .from(documentGenerationValues)
      .where(and(eq(documentGenerationValues.generationId, id), sql`upper(${documentGenerationValues.fieldKey}) = 'NOME'`));
    const encrypted = encryptFieldValue(name);
    let nameValues: GenerationValue[];
    if (nameRows.length > 0) {
      await db.update(documentGenerationValues)
        .set({ fieldValue: encrypted })
        .where(and(eq(documentGenerationValues.generationId, id), sql`upper(${documentGenerationValues.fieldKey}) = 'NOME'`));
      nameValues = nameRows.map(row => ({ id: row.id, generationId: id, fieldKey: row.fieldKey, fieldValue: name }));
    } else {
      const [inserted] = await db.insert(documentGenerationValues)
        .values({ generationId: id, fieldKey: "NOME", fieldValue: encrypted })
        .returning({ id: documentGenerationValues.id });
      nameValues = [{ id: inserted.id, generationId: id, fieldKey: "NOME", fieldValue: name }];
    }

    refreshCadastros(userId);
    revalidatePath("/documentos/[slug]", "page");
    return { name, nameValues };
  });
}

export async function updateGenerationGroupAction(
  generationId: string,
  rawGroupName: string | null
): Promise<ActionResult<{ groupName: string | null }>> {
  return runAction(SCOPE, "updateGenerationGroup", async () => {
    const userId = await requireUserId();
    const id = requireUuid(generationId, "Cadastro da pessoa não encontrado.");
    const groupName = normalizeGroupName(sanitizeText(rawGroupName ?? "", 255));

    const updated = await db.update(documentGenerations)
      .set({ groupName })
      .where(and(eq(documentGenerations.id, id), eq(documentGenerations.userId, userId)))
      .returning({ id: documentGenerations.id });
    if (updated.length === 0) throw new UserFacingError("Cadastro da pessoa não encontrado.");

    refreshCadastros(userId);
    return { groupName };
  });
}

/** Saves the display order of the user's cadastro levels (first = top of the list). */
export async function updateGroupOrderAction(rawGroupNames: string[]): Promise<ActionResult<{ groupNames: string[] }>> {
  return runAction(SCOPE, "updateGroupOrder", async () => {
    const userId = await requireUserId();
    if (!Array.isArray(rawGroupNames)) throw new UserFacingError("Ordem inválida.");

    const groupNames = Array.from(new Set(
      rawGroupNames
        .map(name => normalizeGroupName(sanitizeText(name, 255)))
        .filter((name): name is string => name !== null)
    ));

    if (groupNames.length > 0) {
      await db.insert(cadastroGroupOrder)
        .values(groupNames.map((groupName, position) => ({ userId, groupName, position })))
        .onConflictDoUpdate({
          target: [cadastroGroupOrder.userId, cadastroGroupOrder.groupName],
          set: { position: sql`excluded.position` }
        });
    }

    refreshCadastros(userId);
    return { groupNames };
  });
}

export async function deleteGenerationAction(generationId: string): Promise<ActionResult> {
  return runAction(SCOPE, "deleteGeneration", async () => {
    const userId = await requireUserId();
    const id = requireUuid(generationId, "Cadastro da pessoa não encontrado.");

    await db.delete(documentGenerations).where(and(
      eq(documentGenerations.id, id),
      eq(documentGenerations.userId, userId)
    ));

    refreshCadastros(userId);
    return null;
  });
}

/** Adds a field to a cadastro, or overwrites its value if the field already exists. */
export async function upsertGenerationValueAction(
  generationId: string,
  rawFieldKey: string,
  rawFieldValue: string
): Promise<ActionResult<GenerationValue>> {
  return runAction(SCOPE, "upsertGenerationValue", async () => {
    const userId = await requireUserId();

    const cleanKey = sanitizeText(rawFieldKey, 255);
    if (!cleanKey || !isValidWildcardKey(cleanKey)) {
      throw new UserFacingError("Nome de campo inválido. Use apenas letras, números, espaços ou _.");
    }
    const [[fieldKey, fieldValue]] = Object.entries(sanitizeRecord({ [cleanKey]: rawFieldValue }));
    if (!fieldValue) throw new UserFacingError("O valor não pode ficar vazio.");
    // NOME is the person's name: it changes through renamePersonAction, together with the person
    if (fieldKey.toUpperCase() === "NOME") throw new UserFacingError("Para mudar o nome, use Renomear pessoa.");

    const id = await requireOwnedGeneration(generationId, userId);

    const encryptedFieldValue = encryptFieldValue(fieldValue);
    const [saved] = await db.insert(documentGenerationValues)
      .values({ generationId: id, fieldKey, fieldValue: encryptedFieldValue })
      .onConflictDoUpdate({
        target: [documentGenerationValues.generationId, documentGenerationValues.fieldKey],
        set: { fieldValue: encryptedFieldValue }
      })
      .returning({ id: documentGenerationValues.id });

    refreshCadastros(userId);
    return { id: saved.id, generationId: id, fieldKey, fieldValue };
  });
}

export async function deleteGenerationValueAction(generationId: string, fieldKey: string): Promise<ActionResult> {
  return runAction(SCOPE, "deleteGenerationValue", async () => {
    const userId = await requireUserId();
    const id = await requireOwnedGeneration(generationId, userId);
    if (typeof fieldKey !== "string") throw new UserFacingError("Campo não encontrado.");

    await db.delete(documentGenerationValues).where(and(
      eq(documentGenerationValues.generationId, id),
      eq(documentGenerationValues.fieldKey, fieldKey)
    ));

    refreshCadastros(userId);
    return null;
  });
}

/**
 * What a project gives the generate-document form: its Ficha and its proponent's saved
 * fields, for the model's PROJETO_* and PROPONENTE_* fields. Owner only, like the project.
 */
export async function fetchProjectFillAction(projectId: string): Promise<ActionResult<ProjectFill>> {
  return runAction(SCOPE, "fetchProjectFill", async () => {
    const { userId, project } = await requireOwnedProject(projectId).catch((error: unknown) => {
      if (error instanceof ProjectAccessError) throw new UserFacingError(error.message);
      throw error;
    });

    const [rows, rubricaRows] = await Promise.all([
      // The proponent and their values in one round trip (none → one row with a null value)
      project.proponentGenerationId
        ? db
            .select({ name: documentGenerations.name, value: documentGenerationValues })
            .from(documentGenerations)
            .leftJoin(documentGenerationValues, eq(documentGenerationValues.generationId, documentGenerations.id))
            .where(and(eq(documentGenerations.id, project.proponentGenerationId), eq(documentGenerations.userId, userId)))
        : Promise.resolve([]),
      // The budget's rubricas, as ordered in the spreadsheet; removed ones are gone from the budget
      db
        .select({ id: budgetItems.id, code: budgetItems.code, name: budgetItems.name })
        .from(budgetItems)
        .where(and(eq(budgetItems.projectId, project.id), ne(budgetItems.status, "removed")))
        .orderBy(asc(budgetItems.position)),
    ]);

    const proponent: ProjectFill["proponent"] =
      rows.length > 0
        ? {
            name: rows[0].name,
            values: Object.fromEntries(
              rows.flatMap(({ value }) => (value ? [[value.fieldKey, decryptFieldValue(value.fieldValue)]] : []))
            ),
          }
        : null;

    return {
      name: project.name,
      lawOrCall: project.lawOrCall,
      year: project.year,
      identifier: project.identifier,
      approvedCents: project.approvedCents === null ? null : decryptCents(project.approvedCents),
      proponent,
      rubricas: rubricaRows.map((row) => ({
        id: row.id,
        code: decryptOptional(row.code),
        name: decryptFieldValue(row.name),
      })),
    };
  });
}
