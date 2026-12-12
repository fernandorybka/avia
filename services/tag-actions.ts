"use server";

import { db } from "@/db";
import { templates, tagColors } from "@/db/schema";
import { revalidatePath, updateTag } from "next/cache";
import { eq, and } from "drizzle-orm";
import { auth } from "@clerk/nextjs/server";
import { UserFacingError, type ActionResult } from "@/lib/action-result";
import { sanitizeTags } from "@/lib/sanitize";
import { isValidTagColor } from "@/lib/tag-colors";
import { runAction } from "@/services/action-runner";

const MAX_TAGS_PER_TEMPLATE = 50;

async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new UserFacingError("Sua sessão expirou. Entre de novo.");
  return userId;
}

export async function updateTemplateTags(templateId: string, tags: string[]): Promise<ActionResult> {
  return runAction("tags", "updateTemplateTags", async () => {
    const userId = await requireUserId();
    if (typeof templateId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(templateId)) {
      throw new UserFacingError("Modelo não encontrado.");
    }
    if (!Array.isArray(tags)) throw new UserFacingError("Etiquetas inválidas.");

    // Sanitize: remove control chars, strip empty, deduplicate, limit each tag to 100 chars
    const cleanTags = sanitizeTags(tags.filter((tag): tag is string => typeof tag === "string"));
    if (cleanTags.length > MAX_TAGS_PER_TEMPLATE) {
      throw new UserFacingError(`Um modelo pode ter no máximo ${MAX_TAGS_PER_TEMPLATE} etiquetas.`);
    }

    await db.update(templates)
      .set({ tags: cleanTags })
      .where(and(
        eq(templates.id, templateId),
        eq(templates.userId, userId)
      ));

    updateTag(`templates-${userId}`);
    revalidatePath("/");
    // A project's Documentos tab lists models by tag
    revalidatePath("/projetos", "layout");
    return null;
  });
}

/** Sets the color of a tag for every template and project of the user; null removes it. */
export async function setTagColor(tag: string, color: string | null): Promise<ActionResult> {
  return runAction("tags", "setTagColor", async () => {
    const userId = await requireUserId();

    const [cleanTag] = sanitizeTags(typeof tag === "string" ? [tag] : []);
    if (!cleanTag) throw new UserFacingError("Etiqueta inválida.");

    if (color === null) {
      await db.delete(tagColors).where(and(
        eq(tagColors.userId, userId),
        eq(tagColors.tag, cleanTag)
      ));
    } else {
      if (!isValidTagColor(color)) throw new UserFacingError("Cor inválida.");

      await db.insert(tagColors)
        .values({ userId, tag: cleanTag, color })
        .onConflictDoUpdate({
          target: [tagColors.userId, tagColors.tag],
          set: { color }
        });
    }

    updateTag(`templates-${userId}`);
    // Projects use the same tag colors
    revalidatePath("/projetos", "layout");
    return null;
  });
}
