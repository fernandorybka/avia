import "server-only";

import { cache } from "react";
import { auth, currentUser } from "@clerk/nextjs/server";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { userRoles } from "@/db/schema";
import { parseEmailList, permissionsForRoles, type Permission, type Role } from "@/lib/permissions";

/** Thrown by requirePermission. The message is safe to show and never says what was missing. */
export class AccessDeniedError extends Error {
  constructor() {
    super("Você não tem acesso a isso.");
  }
}

/*
 * Verified e-mails only: an unverified address on a Clerk account must not grant anything.
 * Fast path: the session token carries the primary e-mail (custom claim set in the Clerk
 * dashboard; Clerk only lets a verified address be primary), so no network call is needed.
 * Fallback, for tokens without the claim: currentUser() hits the Clerk API (~1 s), so its
 * result is kept per user for a short while. Role changes always apply immediately
 * (user_roles is read on every request).
 */
const VERIFIED_EMAILS_TTL_MS = 60_000;
const verifiedEmailsByUser = new Map<string, { emails: string[]; expiresAt: number }>();

export const getCurrentUserVerifiedEmails = cache(async (): Promise<string[]> => {
  const { userId, sessionClaims } = await auth();
  if (!userId) return [];

  const claimedEmail = typeof sessionClaims?.email === "string" ? sessionClaims.email.trim().toLowerCase() : "";
  if (claimedEmail) return [claimedEmail];

  const cached = verifiedEmailsByUser.get(userId);
  if (cached && cached.expiresAt > Date.now()) return cached.emails;

  const user = await currentUser();
  const emails =
    user?.emailAddresses
      .filter((entry) => entry.verification?.status === "verified")
      .map((entry) => entry.emailAddress.toLowerCase()) ?? [];

  if (verifiedEmailsByUser.size > 1000) verifiedEmailsByUser.clear();
  verifiedEmailsByUser.set(userId, { emails, expiresAt: Date.now() + VERIFIED_EMAILS_TTL_MS });
  return emails;
});

/** ADMIN_EMAILS (env) is a break-glass admin list, so nobody can lock everyone out via the UI. */
export function getEnvAdminEmails(): Set<string> {
  return parseEmailList(process.env.ADMIN_EMAILS);
}

/** Roles of the signed-in person: rows in user_roles for any verified e-mail, plus admin from ADMIN_EMAILS. */
export const getCurrentUserRoles = cache(async (): Promise<string[]> => {
  const emails = await getCurrentUserVerifiedEmails();
  if (emails.length === 0) return [];

  const rows = await db.select({ role: userRoles.role }).from(userRoles).where(inArray(userRoles.email, emails));
  const roles = new Set(rows.map((row) => row.role));

  const envAdmins = getEnvAdminEmails();
  if (emails.some((email) => envAdmins.has(email))) roles.add("admin" satisfies Role);

  return [...roles];
});

export const getCurrentUserPermissions = cache(async (): Promise<Set<Permission>> => {
  return permissionsForRoles(await getCurrentUserRoles());
});

export async function can(permission: Permission): Promise<boolean> {
  return (await getCurrentUserPermissions()).has(permission);
}

export async function canAny(...permissions: Permission[]): Promise<boolean> {
  const granted = await getCurrentUserPermissions();
  return permissions.some((permission) => granted.has(permission));
}

/** For server actions and route handlers: throws AccessDeniedError when the permission is missing. */
export async function requirePermission(permission: Permission): Promise<void> {
  if (!(await can(permission))) throw new AccessDeniedError();
}
