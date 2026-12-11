/**
 * The top menu, shared by the desktop header and the mobile menu.
 * Grouped: documents first, then the person's work areas, then admin.
 */

export type NavItem = {
  href: string;
  label: string;
  /** Other path prefixes that belong to this item, when its pages live outside its own path. */
  also?: string[];
};

export type NavAccess = {
  canAccessMerch: boolean;
  canAccessProjects: boolean;
  canAccessBordero: boolean;
  canAccessAdmin: boolean;
};

export const HELP_ITEM: NavItem = { href: "/ajuda", label: "Ajuda" };

export function navGroups(access: NavAccess): NavItem[][] {
  const areas: NavItem[] = [];
  if (access.canAccessMerch) areas.push({ href: "/merch", label: "Lojinha" });
  if (access.canAccessProjects) areas.push({ href: "/projetos", label: "Projetos" });
  if (access.canAccessBordero) areas.push({ href: "/bordero", label: "Borderô" });

  const documents: NavItem[] = [
    { href: "/documentos", label: "Documentos" },
    { href: "/pessoas", label: "Pessoas" },
    { href: "/modelos-prontos", label: "Modelos Prontos" },
  ];

  const admin: NavItem[] = access.canAccessAdmin ? [{ href: "/admin", label: "Admin" }] : [];

  return [documents, areas, admin].filter((group) => group.length > 0);
}

/** The item is active on its own page and on every page below it ("/projetos" does not match "/projetos-x"). */
export function isNavItemActive(pathname: string, item: NavItem): boolean {
  return [item.href, ...(item.also ?? [])].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}
