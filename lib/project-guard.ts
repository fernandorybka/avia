import "server-only";

import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { can } from "@/lib/authz";
import { canAccessProject } from "@/lib/project-access";
import { isProjectSlug, isUuid } from "@/lib/slug";

/** Thrown when the person can't use the module or the project isn't theirs. Never reveals which. */
export class ProjectAccessError extends Error {
  constructor() {
    super("Projeto não encontrado.");
  }
}

/** Signed-in person with the projects:use permission. Returns their Clerk userId. */
export const requireProjectManager = cache(async (): Promise<string> => {
  const { userId } = await auth();
  if (!userId || !(await can("projects:use"))) {
    throw new ProjectAccessError();
  }
  return userId;
});

/**
 * The single gate for anything inside a project: projects:use + ownership.
 * Every query that follows must also filter by the returned project id.
 * Actions use this uncached version so a rename is never answered with a stale row.
 */
export async function requireOwnedProject(projectId: string): Promise<{ userId: string; project: typeof projects.$inferSelect }> {
  const userId = await requireProjectManager();
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) {
    throw new ProjectAccessError();
  }

  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project || !canAccessProject({ userId, isManager: true, projectOwnerUserId: project.ownerUserId })) {
    throw new ProjectAccessError();
  }

  return { userId, project };
}

/** Same check, deduplicated per request for rendering: the project layout and its page both call it. */
export const requireOwnedProjectForRender = cache(requireOwnedProject);

/** The project at /projetos/<slug>: slugs are unique per owner, so the lookup is the ownership check. */
export const requireOwnedProjectBySlugForRender = cache(
  async (slug: string): Promise<{ userId: string; project: typeof projects.$inferSelect }> => {
    const userId = await requireProjectManager();
    if (!isProjectSlug(slug)) {
      throw new ProjectAccessError();
    }

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.ownerUserId, userId), eq(projects.slug, slug)))
      .limit(1);
    if (!project) {
      throw new ProjectAccessError();
    }

    return { userId, project };
  }
);

/**
 * Old links were /projetos/<uuid>/...: sends them to the same tab under the project's slug.
 * Does nothing when `param` is already a slug. `subpath` is the tab, e.g. "/rubricas".
 */
export async function redirectLegacyProjectUrl(param: string, subpath = ""): Promise<void> {
  if (!isUuid(param)) return;
  const access = await requireOwnedProject(param).catch(() => null);
  if (!access) notFound();
  redirect(`/projetos/${access.project.slug}${subpath}`);
}
