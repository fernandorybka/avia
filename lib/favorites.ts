/**
 * Things a person can pin to the home page. To make something new favoritable:
 * 1. add its kind here (and a label),
 * 2. add a resolver for it in services/favorite-services.ts,
 * 3. render <FavoriteButton kind="..." targetId={...} /> on its page.
 */
export const FAVORITE_KINDS = ["template", "project"] as const;

export type FavoriteKind = (typeof FAVORITE_KINDS)[number];

export const FAVORITE_KIND_LABELS: Record<FavoriteKind, string> = {
  template: "Modelo",
  project: "Projeto",
};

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
