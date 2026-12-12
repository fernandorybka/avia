import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { favorites, projects, templates } from "@/db/schema";
import { can } from "@/lib/authz";
import { parseProjectTemplateTargetId, sortFavorites, type FavoriteKind, type ResolvedFavorite } from "@/lib/favorites";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type FavoriteTarget = { title: string; href: string };

/**
 * How each kind of favorite is turned into a link. `load` returns only targets that still exist
 * AND that the person may open: it is both what the home page shows and the access check used
 * before saving a favorite. Targets it leaves out (deleted, access lost) are simply hidden.
 */
const FAVORITE_SOURCES: Record<FavoriteKind, { load: (userId: string, ids: string[]) => Promise<Map<string, FavoriteTarget>> }> = {
  template: {
    load: async (userId, ids) => {
      const validIds = ids.filter((id) => UUID.test(id));
      if (validIds.length === 0) return new Map();
      const rows = await db
        .select({ id: templates.id, name: templates.name, slug: templates.slug })
        .from(templates)
        .where(and(inArray(templates.id, validIds), eq(templates.userId, userId)));
      return new Map(rows.map((row) => [row.id, { title: row.name, href: `/documentos/${row.slug}` }]));
    },
  },

  project: {
    load: async (userId, ids) => {
      const validIds = ids.filter((id) => UUID.test(id));
      if (validIds.length === 0 || !(await can("projects:use"))) return new Map();
      const rows = await db
        .select({ id: projects.id, name: projects.name, slug: projects.slug })
        .from(projects)
        .where(and(inArray(projects.id, validIds), eq(projects.ownerUserId, userId)));
      return new Map(rows.map((row) => [row.id, { title: row.name, href: `/projetos/${row.slug}` }]));
    },
  },

  // A model favorited inside a project: opens with the project's data, named after both
  "project-template": {
    load: async (userId, ids) => {
      const pairs = ids.flatMap((id) => {
        const pair = parseProjectTemplateTargetId(id);
        return pair ? [{ id, ...pair }] : [];
      });
      if (pairs.length === 0 || !(await can("projects:use"))) return new Map();
      const [templateRows, projectRows] = await Promise.all([
        db
          .select({ id: templates.id, name: templates.name, slug: templates.slug })
          .from(templates)
          .where(and(inArray(templates.id, pairs.map((p) => p.templateId)), eq(templates.userId, userId))),
        db
          .select({ id: projects.id, name: projects.name, slug: projects.slug })
          .from(projects)
          .where(and(inArray(projects.id, pairs.map((p) => p.projectId)), eq(projects.ownerUserId, userId))),
      ]);
      const templateById = new Map(templateRows.map((row) => [row.id, row]));
      const projectById = new Map(projectRows.map((row) => [row.id, row]));
      const targets = new Map<string, FavoriteTarget>();
      for (const pair of pairs) {
        const template = templateById.get(pair.templateId);
        const project = projectById.get(pair.projectId);
        if (!template || !project) continue;
        targets.set(pair.id, {
          title: `${template.name} · ${project.name}`,
          href: `/documentos/${template.slug}?projeto=${project.slug}`,
        });
      }
      return targets;
    },
  },
};

/** Every favorite the person can still open, most recent first. Two round trips: favorites, then all kinds in parallel. */
export async function getFavorites(userId: string): Promise<ResolvedFavorite[]> {
  const rows = await db
    .select({ kind: favorites.kind, targetId: favorites.targetId, createdAt: favorites.createdAt })
    .from(favorites)
    .where(eq(favorites.userId, userId));
  if (rows.length === 0) return [];

  const idsByKind = new Map<FavoriteKind, string[]>();
  for (const row of rows) {
    const kind = row.kind as FavoriteKind;
    if (!(kind in FAVORITE_SOURCES)) continue;
    idsByKind.set(kind, [...(idsByKind.get(kind) ?? []), row.targetId]);
  }

  const loaded = new Map(
    await Promise.all(
      [...idsByKind].map(async ([kind, ids]) => [kind, await FAVORITE_SOURCES[kind].load(userId, ids)] as const)
    )
  );

  const resolved: ResolvedFavorite[] = [];
  for (const row of rows) {
    const kind = row.kind as FavoriteKind;
    const target = loaded.get(kind)?.get(row.targetId);
    if (target) resolved.push({ kind, targetId: row.targetId, ...target, favoritedAt: row.createdAt });
  }
  return sortFavorites(resolved);
}

export async function isFavorite(userId: string, kind: FavoriteKind, targetId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: favorites.id })
    .from(favorites)
    .where(and(eq(favorites.userId, userId), eq(favorites.kind, kind), eq(favorites.targetId, targetId)))
    .limit(1);
  return Boolean(row);
}

export async function canFavorite(userId: string, kind: FavoriteKind, targetId: string): Promise<boolean> {
  return (await FAVORITE_SOURCES[kind].load(userId, [targetId])).has(targetId);
}
