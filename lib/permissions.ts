/*
 * Role-based access control. Code always checks a PERMISSION, never a role name:
 * roles are only bundles of permissions, so changing what a role can do never touches the checks.
 * Who holds which role lives in the user_roles table (by verified e-mail); see lib/authz.ts.
 */

export const PERMISSIONS = [
  "prepared_templates:manage", // /admin/modelos-prontos (upload, AI, batch, categories); sees private templates
  "merch:sell", // Lojinha: sell screen and sales log (register, fix, delete sales)
  "merch:manage_inventory", // Lojinha: products, sizes and stock
  "projects:use", // Projetos module (each person still only sees their own projects)
  "users:manage", // /admin/usuarios: grant and revoke roles
  "bordero:manage", // /bordero: box office history and analysis (admin only for now)
  "appearance:palettes", // Color palette switcher in the header (admin only for now)
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** Holding any of these shows the Admin menu and opens /admin (merch or projects alone do not). */
export const ADMIN_AREA_PERMISSIONS: readonly Permission[] = ["prepared_templates:manage", "users:manage"];

export const ROLES = {
  admin: [...PERMISSIONS],
  merch_seller: ["merch:sell"],
  merch_manager: ["merch:sell", "merch:manage_inventory"],
  project_manager: ["projects:use"],
} as const satisfies Record<string, readonly Permission[]>;

export type Role = keyof typeof ROLES;

export const ROLE_NAMES = Object.keys(ROLES) as Role[];

export const ROLE_LABELS: Record<Role, { label: string; description: string }> = {
  admin: { label: "Admin", description: "Acesso total, inclusive gerenciar usuários." },
  merch_seller: { label: "Lojinha: vendedor", description: "Registra e corrige vendas." },
  merch_manager: { label: "Lojinha: gerente", description: "Vendas, produtos e estoque." },
  project_manager: { label: "Projetos", description: "Usa o módulo de Projetos (só os próprios)." },
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && Object.hasOwn(ROLES, value);
}

/** Union of the permissions of every role. Unknown role names (e.g. a role removed from code) are ignored. */
export function permissionsForRoles(roles: readonly string[]): Set<Permission> {
  const permissions = new Set<Permission>();
  for (const role of roles) {
    if (!isRole(role)) continue;
    for (const permission of ROLES[role]) permissions.add(permission);
  }
  return permissions;
}

/** Comma-separated e-mail list from an env var, trimmed and lowercased. */
export function parseEmailList(value: string | undefined): Set<string> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lowercased e-mail, or null when it isn't a plausible address. */
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) && email.length <= 254 ? email : null;
}
