"use server";

import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { 
  templates, 
  templatePlaceholders, 
  documentGenerations, 
  documentGenerationValues,
  cadastroGroupOrder
} from "@/db/schema";
import {
  parseDocxPlaceholders,
  normalizeDocxContent,
  validateDocxTemplateFormatting,
} from "@/lib/docx-utils";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq, and, sql } from "drizzle-orm";
import { auth } from "@clerk/nextjs/server";
import { sanitizeText, sanitizeRecord, sanitizeTags, isValidWildcardKey } from "@/lib/sanitize";
import {
  deleteTemplateFromR2,
  getR2KeyFromPointer,
  makeR2Pointer,
  uploadTemplateToR2,
} from "@/lib/r2";
import { decryptFieldValue, encryptFieldValue } from "@/lib/field-encryption";
import { normalizeGroupName } from "@/lib/cadastro-groups";


export async function uploadTemplateAction(formData: FormData) {
  const file = formData.get("file") as File;
  const rawName = (formData.get("templateName") ?? formData.get("name")) as string;
  const rawTags = formData.getAll("tags") as string[];

  if (!file || !rawName) {
    throw new Error("File and name are required");
  }

  const fileName = (file.name || "").toLowerCase();
  if (!fileName.endsWith(".docx")) {
    throw new Error("Formato nao suportado. Envie apenas arquivos .docx.");
  }

  const name = sanitizeText(rawName, 255);
  if (!name) throw new Error("O nome do modelo é inválido.");

  const tags = sanitizeTags(rawTags);

  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const arrayBuffer = await file.arrayBuffer();
  let buffer = Buffer.from(arrayBuffer) as Buffer;
  
  // Normalize wildcards within the document itself before saving
  buffer = await normalizeDocxContent(buffer);
  
  const { text, placeholders } = await parseDocxPlaceholders(buffer);
  const formattingCheck = await validateDocxTemplateFormatting(buffer);

  if (!formattingCheck.isValid) {
    const unresolved = formattingCheck.unresolvedPlaceholders.slice(0, 3).join(", ");
    const invalid = formattingCheck.invalidPlaceholders.slice(0, 3).join(", ");
    const details = [
      formattingCheck.hasDanglingDelimiters
        ? "há delimitadores de coringa abertos/fechados de forma incorreta"
        : null,
      unresolved
        ? `há campos que não podem ser substituídos automaticamente (${unresolved})`
        : null,
      invalid
        ? `há coringas com formato inválido (${invalid})`
        : null,
    ]
      .filter(Boolean)
      .join("; ");

    throw new Error(
      `Erro de formatação no modelo: ${details}. Ajuste os coringas no Word e tente novamente.`
    );
  }

  // Generate a basic slug
  let slug = name.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, '-');
    
  // Simple deduplication logic: append a short random string
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  slug = `${slug}-${randomSuffix}`;

  let r2Key: string | null = null;
  try {
    r2Key = await uploadTemplateToR2({
      userId,
      slug,
      originalFilename: file.name,
      buffer,
      contentType: file.type || undefined,
    });
  } catch (error) {
    console.error("Erro ao enviar modelo para o R2:", error);
    throw new Error(
      "Ops, o armazenamento deu uma tropeçada. Não foi possível enviar seu modelo agora. Verifique a configuração do R2 e tente novamente."
    );
  }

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
          placeholders.map(p => ({
            templateId,
            placeholder: p.placeholder,
            fieldKey: p.fieldKey
          }))
        ),
      ]);
    } else {
      await templateInsert;
    }
  } catch (error) {
    if (r2Key) {
      try {
        await deleteTemplateFromR2(r2Key);
      } catch (cleanupError) {
        console.error("Erro ao limpar arquivo do R2 após falha de upload:", cleanupError);
      }
    }

    console.error("Erro ao salvar template após upload:", error);
    throw new Error(
      "Não foi possível finalizar o upload do modelo. O arquivo foi descartado para evitar inconsistências."
    );
  }

  // Outside the try: redirect() works by throwing, and must never trigger the cleanup above
  updateTag(`templates-${userId}`);
  revalidatePath("/modelos");
  revalidatePath("/cadastros");
  redirect(`/modelo/${slug}`);
}



export async function createGenerationAction(
  templateId: string,
  rawGenerationName: string,
  values: Record<string, string>,
  shouldSave: Record<string, boolean>,
  rawGroupName: string | null = null
) {
  const { userId } = await auth();
  if (!userId) {
    throw new Error("Unauthorized");
  }

  const generationName = sanitizeText(rawGenerationName, 255);
  if (!generationName) throw new Error("O nome do cadastro é inválido.");

  const sanitizedValues = sanitizeRecord(values);
  const groupName = normalizeGroupName(sanitizeText(rawGroupName ?? "", 255));

  let [generation] = await db
    .select()
    .from(documentGenerations)
    .where(and(
      eq(documentGenerations.userId, userId),
      eq(documentGenerations.name, generationName)
    ))
    .limit(1);

  if (!generation) {
    const inserted = await db.insert(documentGenerations).values({
      name: generationName,
      groupName,
      userId,
    }).returning();
    generation = inserted[0];
  } else if (generation.groupName !== groupName) {
    await db.update(documentGenerations)
      .set({ groupName })
      .where(eq(documentGenerations.id, generation.id));
  }

  const upsertPromises = Object.entries(sanitizedValues).map(async ([fieldKey, fieldValue]) => {
    if (!shouldSave[fieldKey]) {
      await db.delete(documentGenerationValues)
        .where(and(
          eq(documentGenerationValues.generationId, generation.id),
          eq(documentGenerationValues.fieldKey, fieldKey)
        ));
    } else {
      const encryptedFieldValue = encryptFieldValue(fieldValue);

      await db.insert(documentGenerationValues)
        .values({
          generationId: generation.id,
          fieldKey,
          fieldValue: encryptedFieldValue,
        })
        .onConflictDoUpdate({
          target: [documentGenerationValues.generationId, documentGenerationValues.fieldKey],
          set: { fieldValue: encryptedFieldValue }
        });
    }
  });

  await Promise.all(upsertPromises);

  updateTag(`cadastros-${userId}`);
  revalidatePath("/cadastros");
  revalidatePath("/modelo/[slug]", "page");

  return { success: true, generationId: generation.id };
}

export async function fetchGenerationValuesAction(generationId: string) {
  const { userId } = await auth();
  if (!userId) {
    throw new Error("Unauthorized");
  }

  const [generation] = await db
    .select({ id: documentGenerations.id })
    .from(documentGenerations)
    .where(and(
      eq(documentGenerations.id, generationId),
      eq(documentGenerations.userId, userId)
    ))
    .limit(1);

  if (!generation) {
    throw new Error("Cadastro não encontrado.");
  }

  const values = await db
    .select()
    .from(documentGenerationValues)
    .where(eq(documentGenerationValues.generationId, generationId));

  return values.map((value) => ({
    ...value,
    fieldValue: decryptFieldValue(value.fieldValue),
  }));
}

export async function updateGenerationGroupAction(generationId: string, rawGroupName: string | null) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const groupName = normalizeGroupName(sanitizeText(rawGroupName ?? "", 255));

  await db.update(documentGenerations)
    .set({ groupName })
    .where(and(
      eq(documentGenerations.id, generationId),
      eq(documentGenerations.userId, userId)
    ));

  updateTag(`cadastros-${userId}`);
  revalidatePath("/cadastros");
  return { success: true, groupName };
}

/** Saves the display order of the user's cadastro levels (first = top of the list). */
export async function updateGroupOrderAction(rawGroupNames: string[]) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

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

  updateTag(`cadastros-${userId}`);
  revalidatePath("/cadastros");
  return { success: true, groupNames };
}

export async function deleteGenerationAction(generationId: string) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  await db.delete(documentGenerations).where(and(
    eq(documentGenerations.id, generationId),
    eq(documentGenerations.userId, userId)
  ));

  updateTag(`cadastros-${userId}`);
  revalidatePath("/cadastros");
  return { success: true };
}
export async function deleteTemplateAction(templateId: string) {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");

  const [template] = await db
    .select({ storageUrl: templates.storageUrl })
    .from(templates)
    .where(and(eq(templates.id, templateId), eq(templates.userId, userId)))
    .limit(1);

  if (!template) {
    throw new Error("Template não encontrado.");
  }

  if (!template.storageUrl) {
    throw new Error("Template sem referencia de armazenamento no R2.");
  }

  // Row first: a file left in R2 is harmless, a row pointing at a deleted file is not
  await db.delete(templates).where(and(
    eq(templates.id, templateId),
    eq(templates.userId, userId)
  ));

  try {
    await deleteTemplateFromR2(getR2KeyFromPointer(template.storageUrl));
  } catch (error) {
    console.error("Erro ao remover arquivo do R2:", error);
  }

  updateTag(`templates-${userId}`);
  revalidatePath("/modelos");
  revalidatePath("/cadastros");
  return { success: true };
}

type FieldActionResult = { ok: true; fieldKey: string; fieldValue: string; id: string } | { ok: false; error: string };

async function findOwnedGeneration(generationId: string, userId: string) {
  const [generation] = await db
    .select({ id: documentGenerations.id })
    .from(documentGenerations)
    .where(and(eq(documentGenerations.id, generationId), eq(documentGenerations.userId, userId)))
    .limit(1);
  return generation ?? null;
}

/** Adds a field to a cadastro, or overwrites its value if the field already exists. */
export async function upsertGenerationValueAction(
  generationId: string,
  rawFieldKey: string,
  rawFieldValue: string
): Promise<FieldActionResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, error: "Não autorizado." };

  const cleanKey = sanitizeText(rawFieldKey, 255);
  if (!cleanKey || !isValidWildcardKey(cleanKey)) {
    return { ok: false, error: "Nome de campo inválido. Use apenas letras, números, espaços ou _." };
  }
  const [[fieldKey, fieldValue]] = Object.entries(sanitizeRecord({ [cleanKey]: rawFieldValue }));
  if (!fieldValue) return { ok: false, error: "O valor não pode ficar vazio." };

  if (!(await findOwnedGeneration(generationId, userId))) {
    return { ok: false, error: "Cadastro não encontrado." };
  }

  const encryptedFieldValue = encryptFieldValue(fieldValue);
  const [saved] = await db.insert(documentGenerationValues)
    .values({ generationId, fieldKey, fieldValue: encryptedFieldValue })
    .onConflictDoUpdate({
      target: [documentGenerationValues.generationId, documentGenerationValues.fieldKey],
      set: { fieldValue: encryptedFieldValue }
    })
    .returning({ id: documentGenerationValues.id });

  updateTag(`cadastros-${userId}`);
  revalidatePath("/cadastros");
  return { ok: true, id: saved.id, fieldKey, fieldValue };
}

export async function deleteGenerationValueAction(
  generationId: string,
  fieldKey: string
): Promise<{ ok: boolean; error?: string }> {
  const { userId } = await auth();
  if (!userId) return { ok: false, error: "Não autorizado." };

  if (!(await findOwnedGeneration(generationId, userId))) {
    return { ok: false, error: "Cadastro não encontrado." };
  }

  await db.delete(documentGenerationValues).where(and(
    eq(documentGenerationValues.generationId, generationId),
    eq(documentGenerationValues.fieldKey, fieldKey)
  ));

  updateTag(`cadastros-${userId}`);
  revalidatePath("/cadastros");
  return { ok: true };
}
