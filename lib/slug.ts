/** "Festival de Inverno 2026!" → "festival-de-inverno-2026". Accents are dropped, anything else odd too. */
export function slugify(text: string, maxLength = 60): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, maxLength)
    .replace(/-+$/, "");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/**
 * URL segments under /projetos that are pages of their own: a project with one of these
 * slugs would never be reached, the static route wins.
 */
const RESERVED_PROJECT_SLUGS = new Set(["tipos"]);

/** What a project named `name` is called in URLs, before any "-2" that tells it from a namesake. */
function projectSlugBase(name: string): string {
  const base = slugify(name) || "projeto";
  return RESERVED_PROJECT_SLUGS.has(base) || isUuid(base) ? `${base}-projeto` : base;
}

/**
 * The slug for a project named `name`, free among the owner's `taken` slugs:
 * "festival", then "festival-2", "festival-3"... Never a reserved word nor a UUID
 * (old /projetos/<uuid> links are told apart from slugs by their shape).
 */
export function uniqueProjectSlug(name: string, taken: Iterable<string>): string {
  const base = projectSlugBase(name);
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

/**
 * Slug after a rename. Kept when the name still gives the same slug ("Festival" → "FESTIVAL!",
 * or "festival-2" renamed back to "Festival"), so links only change when the name really does.
 * `takenByOthers` are the owner's other projects' slugs.
 */
export function projectSlugAfterRename(name: string, current: string, takenByOthers: Iterable<string>): string {
  const base = projectSlugBase(name);
  const suffix = current.startsWith(`${base}-`) ? current.slice(base.length + 1) : null;
  if (current === base || (suffix !== null && /^\d+$/.test(suffix))) return current;
  return uniqueProjectSlug(name, takenByOthers);
}

/** Shape of a project slug, checked before it reaches a query. */
export function isProjectSlug(value: string): boolean {
  return /^[a-z0-9-]{1,80}$/.test(value);
}
