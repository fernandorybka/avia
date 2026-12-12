/**
 * Things a person can pin to the home page. To make something new favoritable:
 * 1. add its kind here (and a label),
 * 2. add a resolver for it in services/favorite-services.ts,
 * 3. render <FavoriteButton kind="..." targetId={...} /> on its page.
 */
export const FAVORITE_KINDS = ["template", "project", "project-template"] as const;

export type FavoriteKind = (typeof FAVORITE_KINDS)[number];

export const FAVORITE_KIND_LABELS: Record<FavoriteKind, string> = {
  template: "Modelo",
  project: "Projeto",
  "project-template": "Modelo do projeto",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A model favorited from inside a project opens with that project's data: its target
 * keeps both, as "<projectId>:<templateId>".
 */
export function projectTemplateTargetId(projectId: string, templateId: string): string {
  return `${projectId}:${templateId}`;
}

export function parseProjectTemplateTargetId(targetId: string): { projectId: string; templateId: string } | null {
  const [projectId, templateId, ...rest] = targetId.split(":");
  if (rest.length > 0 || !UUID.test(projectId ?? "") || !UUID.test(templateId ?? "")) return null;
  return { projectId, templateId };
}

export function isFavoriteKind(value: unknown): value is FavoriteKind {
  return typeof value === "string" && (FAVORITE_KINDS as readonly string[]).includes(value);
}

/** A favorite as shown on the home page, already checked for access. */
export type ResolvedFavorite = {
  kind: FavoriteKind;
  targetId: string;
  title: string;
  href: string;
  favoritedAt: Date;
};

const MAX_TARGET_ID_LENGTH = 128;

export function isValidTargetId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_TARGET_ID_LENGTH;
}

/** Most recently favorited first. */
export function sortFavorites(items: ResolvedFavorite[]): ResolvedFavorite[] {
  return [...items].sort((a, b) => b.favoritedAt.getTime() - a.favoritedAt.getTime());
}
