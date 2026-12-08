"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { preparedTemplateCategories, preparedTemplates } from "@/db/schema";
import { GENERIC_ACTION_ERROR, UserFacingError, type ActionResult } from "@/lib/action-result";
import { AccessDeniedError, requirePermission } from "@/lib/authz";
import { sanitizeText } from "@/lib/sanitize";
import { buildCategoryPathKey, normalizeCategoryPath } from "@/lib/prepared-template-categories";
import { PreparedTemplateFormError, type PreparedTemplateFormErrorCode } from "@/lib/prepared-template-form-errors";
import {
  deleteTemplateFromR2,
  getR2KeyFromPointer,
  makeR2Pointer,
  uploadPreparedTemplateToR2,
} from "@/lib/r2";
import {
  applyDocxSlotWildcards,
  assertTemplateFormatting,
  extractDocxSlotSummary,
  parseDocxPlaceholders,
} from "@/lib/docx-utils";
import { getTemplateSuggestionProvider } from "@/lib/ai/template-suggester";
import { resolveCanonicalWildcardKey } from "@/lib/wildcard-catalog";
import { reportActionError, runAction } from "@/services/action-runner";

type SlotSuggestionPreview = {
  slot: number;
  fieldKey: string;
  confidence: number;
  reason?: string;
  context: string;
};

type BatchSuggestionItem = {
  index: number;
  originalFilename: string;
  suggestedName: string;
  suggestions: SlotSuggestionPreview[];
  error?: string;
};

const SCOPE = "prepared-templates";
const ADMIN_PATH = "/admin/modelos-prontos";
const CATEGORIES_PATH = "/admin/modelos-prontos/categorias";
const KEEP_BLANK_SLOT_TOKEN = "__KEEP_BLANK__";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ---------- Runners ---------- */

/** For actions called from client components: the outcome comes back as a value. */
async function runManageAction<T>(name: string, action: () => Promise<T>): Promise<ActionResult<T>> {
  return runAction(SCOPE, name, async () => {
    await requirePermission("prepared_templates:manage");
    return action();
  });
}

/**
 * For forms that post straight to the action from a server page (no client code to read a
 * result): success redirects with ?status=, failure redirects back with ?error=<code>.
 */
async function runFormAction(name: string, errorPath: string, action: () => Promise<void>): Promise<void> {
  let code: PreparedTemplateFormErrorCode;
  try {
    await requirePermission("prepared_templates:manage");
    await action();
    return;
  } catch (error) {
    unstable_rethrow(error); // the success redirect
    if (error instanceof PreparedTemplateFormError) {
      code = error.code;
    } else if (error instanceof AccessDeniedError) {
      code = "access-denied";
    } else {
      reportActionError(SCOPE, name, error);
      code = "unexpected";
    }
  }
  redirect(`${errorPath}?error=${code}`);
}

/** Message to show for one failed item of a batch (unexpected errors are reported, not shown). */
function batchItemError(name: string, error: unknown): string {
  if (error instanceof UserFacingError) return error.message;
  reportActionError(SCOPE, name, error);
  return GENERIC_ACTION_ERROR;
}

function revalidatePreparedTemplates(...extraPaths: string[]) {
  updateTag("prepared-templates-public");
  revalidatePath("/modelos-prontos");
  revalidatePath(ADMIN_PATH);
  for (const path of extraPaths) revalidatePath(path);
}

/* ---------- Input ---------- */

function requireTemplateId(value: unknown): string {
  const id = typeof value === "string" ? value.trim() : "";
  if (!UUID.test(id)) throw new PreparedTemplateFormError("invalid-id");
  return id;
}

function requireCategoryPath(value: unknown): { categoryPath: string; categoryPathKey: string } {
  const categoryPath = normalizeCategoryPath(typeof value === "string" ? value : "");
  if (!categoryPath) throw new PreparedTemplateFormError("invalid-category");
  return { categoryPath, categoryPathKey: buildCategoryPathKey(categoryPath) };
}

function requireDocxFile(value: FormDataEntryValue | null | undefined): File {
  if (!(value instanceof File) || !value.name.toLowerCase().endsWith(".docx")) {
    throw new UserFacingError("Formato não suportado. Envie apenas arquivos .docx.");
  }
  return value;
}

/** Called after the row is gone: a file left behind in R2 is harmless, a row pointing at a deleted file is not. */
async function deleteR2Quietly(storageUrls: string[]) {
  for (const storageUrl of storageUrls) {
    try {
      await deleteTemplateFromR2(getR2KeyFromPointer(storageUrl));
    } catch {
      console.error("[prepared-templates] could not delete a file from R2");
    }
  }
}

function extractSlotContexts(textWithSlots: string, slotCount: number): Record<number, string> {
  const contexts: Record<number, string> = {};
  const normalized = textWithSlots.replace(/\s+/g, " ").trim();

  for (let i = 1; i <= slotCount; i += 1) {
    const marker = `[SLOT_${i}]`;
    const idx = normalized.indexOf(marker);
    if (idx < 0) {
      contexts[i] = "";
      continue;
    }
    const left = Math.max(0, idx - 60);
    const right = Math.min(normalized.length, idx + marker.length + 60);
    contexts[i] = normalized.slice(left, right).trim();
  }

  return contexts;
}

function parseSlotFieldKeys(parsed: unknown): string[] {
  if (!Array.isArray(parsed)) {
    throw new UserFacingError("Mapeamento de slots inválido (esperado: array).");
  }

  return parsed.map((item, index) => {
    const key = String(item ?? "").trim();
    if (key === KEEP_BLANK_SLOT_TOKEN) {
      return "";
    }
    if (!key) return `CAMPO_${index + 1}`;
    return resolveCanonicalWildcardKey(key);
  });
}

function parseSlotFieldKeysJson(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  try {
    return parseSlotFieldKeys(JSON.parse(trimmed));
  } catch (error) {
    if (error instanceof UserFacingError) throw error;
    throw new UserFacingError("Mapeamento de slots inválido (JSON malformado).");
  }
}

function slotSummaryOrThrow(buffer: Buffer, message: string) {
  const summary = extractDocxSlotSummary(buffer);
  if (summary.slotCount === 0) throw new UserFacingError(message);
  return summary;
}

async function maybePrepareTemplateWithAi(buffer: Buffer, mode: string, predefinedSlotKeys?: string[]): Promise<Buffer> {
  if (mode !== "ai") {
    return buffer;
  }

  const { textWithSlots, slotCount } = slotSummaryOrThrow(
    buffer,
    "Não encontrei lacunas com sublinhado (_____) no documento original para converter em coringas automaticamente."
  );

  let slotKeys = predefinedSlotKeys;

  if (!slotKeys || slotKeys.length === 0) {
    const provider = getTemplateSuggestionProvider();
    const result = await provider.suggestSlotKeys({ textWithSlots, slotCount });
    slotKeys = result.slots.map((item) => item.fieldKey);
  }

  return applyDocxSlotWildcards(buffer, slotKeys);
}

/** Wildcards applied (when in AI mode), then parsed and checked: throws a message for the person if broken. */
async function prepareTemplateBuffer(file: File, mode: string, slotFieldKeys: string[]): Promise<Buffer> {
  const buffer = await maybePrepareTemplateWithAi(Buffer.from(await file.arrayBuffer()), mode, slotFieldKeys);
  await parseDocxPlaceholders(buffer);
  await assertTemplateFormatting(buffer);
  return buffer;
}

function buildSlug(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "modelo-pronto"}-${suffix}`;
}

function parseBatchPayload(raw: string): Array<{ index: number; name: string; slotFieldKeys: string[] }> {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new UserFacingError("Payload de publicação em lote inválido (JSON malformado).");
  }

  if (!Array.isArray(parsed)) {
    throw new UserFacingError("Payload de publicação em lote inválido (esperado: array).");
  }

  return parsed.map((item) => {
    if (!item || typeof item !== "object") {
      throw new UserFacingError("Payload de publicação em lote inválido.");
    }

    const obj = item as Record<string, unknown>;
    const index = Number(obj.index);
    if (!Number.isInteger(index) || index < 0) {
      throw new UserFacingError("Payload de publicação em lote contém índice inválido.");
    }

    return {
      index,
      name: sanitizeText(String(obj.name ?? ""), 255),
      slotFieldKeys: parseSlotFieldKeys(obj.slotFieldKeys ?? []),
    };
  });
}

async function resolvePreparedTemplateCategoryId(categoryPath: string, categoryPathKey: string): Promise<string> {
  const [existingCategory] = await db
    .select({ id: preparedTemplateCategories.id, path: preparedTemplateCategories.path })
    .from(preparedTemplateCategories)
    .where(
      or(
        eq(preparedTemplateCategories.pathKey, categoryPathKey),
        eq(preparedTemplateCategories.path, categoryPath)
      )
    )
    .limit(1);

  if (existingCategory) {
    if (existingCategory.path !== categoryPath) {
      await db
        .update(preparedTemplateCategories)
        .set({ path: categoryPath })
        .where(eq(preparedTemplateCategories.id, existingCategory.id));
    }
    return existingCategory.id;
  }

  try {
    const [insertedCategory] = await db
      .insert(preparedTemplateCategories)
      .values({
        path: categoryPath,
        pathKey: categoryPathKey,
      })
      .returning({ id: preparedTemplateCategories.id });

    return insertedCategory.id;
  } catch {
    // Lost a race with another request creating the same category
    const [categoryAfterConflict] = await db
      .select({ id: preparedTemplateCategories.id })
      .from(preparedTemplateCategories)
      .where(
        or(
          eq(preparedTemplateCategories.pathKey, categoryPathKey),
          eq(preparedTemplateCategories.path, categoryPath)
        )
      )
      .limit(1);

    if (!categoryAfterConflict) {
      throw new Error("Could not resolve the prepared template category");
    }

    return categoryAfterConflict.id;
  }
}

/** Uploads the file, then inserts the row; the file is removed again if the insert fails. */
async function storePreparedTemplate(params: {
  slug: string;
  name: string;
  categoryId: string;
  file: File;
  buffer: Buffer;
  isPublic: boolean;
}) {
  const r2Key = await uploadPreparedTemplateToR2({
    slug: params.slug,
    originalFilename: params.file.name,
    buffer: params.buffer,
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ownerUserId: null,
  });

  try {
    const [inserted] = await db
      .insert(preparedTemplates)
      .values({
        slug: params.slug,
        name: params.name,
        categoryId: params.categoryId,
        storageUrl: makeR2Pointer(r2Key),
        isPublic: params.isPublic,
        ownerUserId: null,
      })
      .returning({ id: preparedTemplates.id, name: preparedTemplates.name, isPublic: preparedTemplates.isPublic });
    return inserted;
  } catch (error) {
    await deleteR2Quietly([makeR2Pointer(r2Key)]);
    throw error;
  }
}

/* ---------- AI suggestions ---------- */

export async function suggestPreparedTemplateSlotsAction(formData: FormData): Promise<ActionResult<{
  suggestedName: string;
  suggestions: SlotSuggestionPreview[];
}>> {
  return runManageAction("suggestSlots", async () => {
    const file = requireDocxFile(formData.get("file"));
    const buffer = Buffer.from(await file.arrayBuffer());
    const { textWithSlots, slotCount } = slotSummaryOrThrow(
      buffer,
      "Não encontrei lacunas com sublinhado (_____) para sugerir coringas."
    );

    const provider = getTemplateSuggestionProvider();
    const result = await provider.suggestSlotKeys({ textWithSlots, slotCount });
    const contexts = extractSlotContexts(textWithSlots, slotCount);

    return {
      suggestedName: result.suggestedTemplateName,
      suggestions: result.slots.map((item) => ({
        slot: item.slot,
        fieldKey: item.fieldKey,
        confidence: item.confidence,
        reason: item.reason,
        context: contexts[item.slot] ?? "",
      })),
    };
  });
}

export async function suggestPreparedTemplateBatchAction(formData: FormData): Promise<ActionResult<{ items: BatchSuggestionItem[] }>> {
  return runManageAction("suggestBatch", async () => {
    const files = formData.getAll("files");
    if (files.length === 0) {
      throw new UserFacingError("Envie ao menos um arquivo .docx.");
    }

    const provider = getTemplateSuggestionProvider();

    const items = await Promise.all(
      files.map(async (entry, index): Promise<BatchSuggestionItem> => {
        const originalFilename = entry instanceof File ? entry.name : `arquivo-${index + 1}`;
        try {
          const file = requireDocxFile(entry);
          const buffer = Buffer.from(await file.arrayBuffer());
          const { textWithSlots, slotCount } = slotSummaryOrThrow(
            buffer,
            "Não encontrei lacunas com sublinhado (_____) neste arquivo."
          );

          const result = await provider.suggestSlotKeys({ textWithSlots, slotCount });
          const contexts = extractSlotContexts(textWithSlots, slotCount);

          return {
            index,
            originalFilename,
            suggestedName: result.suggestedTemplateName,
            suggestions: result.slots.map((item) => ({
              slot: item.slot,
              fieldKey: item.fieldKey,
              confidence: item.confidence,
              reason: item.reason,
              context: contexts[item.slot] ?? "",
            })),
          };
        } catch (error) {
          return {
            index,
            originalFilename,
            suggestedName: "",
            suggestions: [],
            error: batchItemError("suggestBatch", error),
          };
        }
      })
    );

    return { items };
  });
}

/* ---------- Publishing ---------- */

export async function createPreparedTemplateAction(formData: FormData): Promise<ActionResult> {
  return runManageAction("create", async () => {
    const file = requireDocxFile(formData.get("file"));
    const name = sanitizeText(String(formData.get("name") ?? ""), 255);
    if (!name) throw new PreparedTemplateFormError("empty-name");

    const { categoryPath, categoryPathKey } = requireCategoryPath(formData.get("categoryPath"));
    const preparationMode = String(formData.get("preparationMode") ?? "manual").toLowerCase();
    const slotFieldKeys = parseSlotFieldKeysJson(String(formData.get("slotFieldKeysJson") ?? ""));

    const buffer = await prepareTemplateBuffer(file, preparationMode, slotFieldKeys);
    const categoryId = await resolvePreparedTemplateCategoryId(categoryPath, categoryPathKey);
    await storePreparedTemplate({ slug: buildSlug(name), name, categoryId, file, buffer, isPublic: true });

    revalidatePreparedTemplates();
    redirect(`${ADMIN_PATH}?status=uploaded`);
  });
}

export async function publishPreparedTemplateBatchAction(formData: FormData): Promise<ActionResult<{
  created: number;
  failed: number;
  createdItems: Array<{ id: string; name: string; file: string; isPublic: boolean }>;
  errors: Array<{ file: string; message: string }>;
}>> {
  return runManageAction("publishBatch", async () => {
    const files = formData.getAll("files");
    if (files.length === 0) {
      throw new UserFacingError("Envie ao menos um arquivo .docx.");
    }

    const { categoryPath, categoryPathKey } = requireCategoryPath(formData.get("categoryPath"));
    const payload = parseBatchPayload(String(formData.get("batchPayload") ?? ""));
    if (payload.length === 0) {
      throw new UserFacingError("Payload de publicação em lote vazio.");
    }
    const categoryId = await resolvePreparedTemplateCategoryId(categoryPath, categoryPathKey);

    const errors: Array<{ file: string; message: string }> = [];
    const createdItems: Array<{ id: string; name: string; file: string; isPublic: boolean }> = [];

    for (const item of payload) {
      const entry = files[item.index];
      const displayName = entry instanceof File ? entry.name : `arquivo-${item.index + 1}`;

      try {
        if (!entry) {
          throw new UserFacingError("Arquivo não encontrado para este item do lote.");
        }
        const file = requireDocxFile(entry);
        const name = sanitizeText(item.name, 255);
        if (!name) throw new PreparedTemplateFormError("empty-name");

        const buffer = await prepareTemplateBuffer(file, "ai", item.slotFieldKeys);
        const inserted = await storePreparedTemplate({ slug: buildSlug(name), name, categoryId, file, buffer, isPublic: false });
        createdItems.push({ id: inserted.id, name: inserted.name, file: displayName, isPublic: inserted.isPublic });
      } catch (error) {
        errors.push({ file: displayName, message: batchItemError("publishBatch", error) });
      }
    }

    if (createdItems.length > 0) {
      revalidatePreparedTemplates("/admin/modelos-prontos/categorias");
    }

    return {
      created: createdItems.length,
      failed: errors.length,
      createdItems,
      errors,
    };
  });
}

/* ---------- Managing published templates ---------- */

export async function deletePreparedTemplateAction(formData: FormData): Promise<void> {
  return runFormAction("delete", ADMIN_PATH, async () => {
    await deletePreparedTemplate(requireTemplateId(formData.get("id")));
    revalidatePreparedTemplates();
    redirect(`${ADMIN_PATH}?status=deleted`);
  });
}

export async function deletePreparedTemplateInlineAction(templateId: string): Promise<ActionResult> {
  return runManageAction("deleteInline", async () => {
    await deletePreparedTemplate(requireTemplateId(templateId));
    revalidatePreparedTemplates("/admin/modelos-prontos/lote");
    return null;
  });
}

async function deletePreparedTemplate(id: string) {
  const [deleted] = await db
    .delete(preparedTemplates)
    .where(eq(preparedTemplates.id, id))
    .returning({ storageUrl: preparedTemplates.storageUrl });

  if (!deleted) throw new PreparedTemplateFormError("not-found");
  await deleteR2Quietly([deleted.storageUrl]);
}

async function setPreparedTemplateVisibility(id: string, makePublic: boolean): Promise<boolean> {
  const [updated] = await db
    .update(preparedTemplates)
    .set({ isPublic: makePublic })
    .where(eq(preparedTemplates.id, id))
    .returning({ isPublic: preparedTemplates.isPublic });

  if (!updated) throw new PreparedTemplateFormError("not-found");
  return updated.isPublic;
}

export async function setPreparedTemplateVisibilityAction(formData: FormData): Promise<void> {
  return runFormAction("setVisibility", ADMIN_PATH, async () => {
    const makePublic = formData.get("makePublic") === "true";
    await setPreparedTemplateVisibility(requireTemplateId(formData.get("id")), makePublic);
    revalidatePreparedTemplates();
    redirect(`${ADMIN_PATH}?status=${makePublic ? "shown" : "hidden"}`);
  });
}

export async function setPreparedTemplateVisibilityInlineAction(
  templateId: string,
  makePublic: boolean
): Promise<ActionResult<{ isPublic: boolean }>> {
  return runManageAction("setVisibilityInline", async () => {
    const isPublic = await setPreparedTemplateVisibility(requireTemplateId(templateId), makePublic === true);
    revalidatePreparedTemplates("/admin/modelos-prontos/lote");
    return { isPublic };
  });
}

export async function applyPreparedTemplateBulkAction(formData: FormData): Promise<void> {
  return runFormAction("bulk", ADMIN_PATH, async () => {
    const operation = String(formData.get("operation") ?? "");
    const rawIds = formData.getAll("ids").map((value) => String(value).trim()).filter(Boolean);
    const ids = Array.from(new Set(rawIds.map(requireTemplateId)));

    if (ids.length === 0) {
      redirect(`${ADMIN_PATH}?status=bulk-empty`);
    }

    if (operation === "show" || operation === "hide") {
      const makePublic = operation === "show";
      await db.update(preparedTemplates).set({ isPublic: makePublic }).where(inArray(preparedTemplates.id, ids));

      revalidatePreparedTemplates("/admin/modelos-prontos/lote");
      redirect(`${ADMIN_PATH}?status=${makePublic ? "bulk-shown" : "bulk-hidden"}`);
    }

    if (operation === "delete") {
      const deleted = await db
        .delete(preparedTemplates)
        .where(inArray(preparedTemplates.id, ids))
        .returning({ storageUrl: preparedTemplates.storageUrl });
      await deleteR2Quietly(deleted.map((template) => template.storageUrl));

      revalidatePreparedTemplates("/admin/modelos-prontos/lote");
      redirect(`${ADMIN_PATH}?status=bulk-deleted`);
    }

    throw new PreparedTemplateFormError("invalid-operation");
  });
}

/** Called from a client dialog: redirects on success, returns the error otherwise. */
export async function renamePreparedTemplateAction(formData: FormData): Promise<ActionResult> {
  return runManageAction("rename", async () => {
    const id = requireTemplateId(formData.get("id"));
    const newName = sanitizeText(String(formData.get("name") ?? ""), 255);
    if (!newName) throw new PreparedTemplateFormError("empty-name");

    const updated = await db
      .update(preparedTemplates)
      .set({ name: newName })
      .where(eq(preparedTemplates.id, id))
      .returning({ id: preparedTemplates.id });

    if (updated.length === 0) throw new PreparedTemplateFormError("not-found");

    revalidatePreparedTemplates();
    redirect(`${ADMIN_PATH}?status=renamed`);
  });
}

/* ---------- Categories ---------- */

export async function createPreparedTemplateCategoryAction(formData: FormData): Promise<void> {
  return runFormAction("createCategory", CATEGORIES_PATH, async () => {
    const { categoryPath, categoryPathKey } = requireCategoryPath(formData.get("categoryPath"));
    await resolvePreparedTemplateCategoryId(categoryPath, categoryPathKey);

    revalidatePreparedTemplates(CATEGORIES_PATH);
    redirect(`${CATEGORIES_PATH}?status=created`);
  });
}

export async function renamePreparedTemplateCategoryAction(formData: FormData): Promise<void> {
  return runFormAction("renameCategory", CATEGORIES_PATH, async () => {
    const categoryId = requireTemplateId(formData.get("id"));
    const { categoryPath, categoryPathKey } = requireCategoryPath(formData.get("categoryPath"));

    const [currentCategory] = await db
      .select({ id: preparedTemplateCategories.id })
      .from(preparedTemplateCategories)
      .where(eq(preparedTemplateCategories.id, categoryId))
      .limit(1);

    if (!currentCategory) throw new PreparedTemplateFormError("category-not-found");

    const [targetCategory] = await db
      .select({ id: preparedTemplateCategories.id })
      .from(preparedTemplateCategories)
      .where(eq(preparedTemplateCategories.pathKey, categoryPathKey))
      .limit(1);

    if (targetCategory && targetCategory.id !== categoryId) {
      // neon-http has no interactive transactions; a batch runs as one transaction
      await db.batch([
        db
          .update(preparedTemplates)
          .set({ categoryId: targetCategory.id })
          .where(eq(preparedTemplates.categoryId, categoryId)),
        db.delete(preparedTemplateCategories).where(eq(preparedTemplateCategories.id, categoryId)),
      ]);

      revalidatePreparedTemplates(CATEGORIES_PATH);
      redirect(`${CATEGORIES_PATH}?status=merged`);
    }

    await db
      .update(preparedTemplateCategories)
      .set({ path: categoryPath, pathKey: categoryPathKey })
      .where(eq(preparedTemplateCategories.id, categoryId));

    revalidatePreparedTemplates(CATEGORIES_PATH);
    redirect(`${CATEGORIES_PATH}?status=renamed`);
  });
}

export async function deletePreparedTemplateCategoryAction(formData: FormData): Promise<void> {
  return runFormAction("deleteCategory", CATEGORIES_PATH, async () => {
    const categoryId = requireTemplateId(formData.get("id"));
    await db.delete(preparedTemplateCategories).where(eq(preparedTemplateCategories.id, categoryId));

    revalidatePreparedTemplates(CATEGORIES_PATH);
    redirect(`${CATEGORIES_PATH}?status=deleted`);
  });
}
