import "server-only";

import { and, arrayOverlaps, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { projects, templates } from "@/db/schema";
import { getTagColors } from "@/services/template-services";

/*
 * The project's Documentos tab: the owner's models sharing at least one tag with the project.
 * Callers must have passed requireOwnedProject first; queries stay scoped to the owner.
 */

export type ProjectTemplateView = { id: string; slug: string; name: string; tags: string[]; createdAt: Date };

export type ProjectDocumentsData = {
  projectTags: string[];
  templates: ProjectTemplateView[];
  /** Every tag on the owner's models, offered when editing a card's tags. */
  allTemplateTags: string[];
  tagColors: Record<string, string>;
};

export async function getProjectDocumentsData(project: typeof projects.$inferSelect): Promise<ProjectDocumentsData> {
  const projectTags = project.tags;

  const [templateRows, tagRows, tagColors] = await Promise.all([
    projectTags.length === 0
      ? Promise.resolve([])
      : db
          .select({ id: templates.id, slug: templates.slug, name: templates.name, tags: templates.tags, createdAt: templates.createdAt })
          .from(templates)
          .where(and(eq(templates.userId, project.ownerUserId), arrayOverlaps(templates.tags, projectTags)))
          .orderBy(asc(templates.name)),
    db.select({ tags: templates.tags }).from(templates).where(eq(templates.userId, project.ownerUserId)),
    getTagColors(project.ownerUserId),
  ]);

  return {
    projectTags,
    templates: templateRows.sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    allTemplateTags: Array.from(new Set(tagRows.flatMap((row) => row.tags))).sort(),
    tagColors,
  };
}
