"use server";

import * as Sentry from "@sentry/nextjs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { userRoles } from "@/db/schema";
import { AccessDeniedError, getCurrentUserVerifiedEmails, requirePermission } from "@/lib/authz";
import { isRole, normalizeEmail } from "@/lib/permissions";
import { redactedError } from "@/lib/sentry-scrub";

type ActionResult = { ok: true } | { ok: false; error: string };

class UserRoleError extends Error {}

async function runUserRoleAction(name: string, action: () => Promise<void>): Promise<ActionResult> {
  try {
    await requirePermission("users:manage");
    await action();
    revalidatePath("/", "layout"); // Header menus depend on roles
    return { ok: true };
  } catch (error) {
    if (error instanceof UserRoleError || error instanceof AccessDeniedError) {
      return { ok: false, error: error.message };
    }
    const report = redactedError("user-roles", name, error);
    Sentry.captureException(report, { tags: { action: name, module: "user-roles" } });
    console.error(report.message);
    return { ok: false, error: "Não foi possível salvar. Tente de novo." };
  }
}

function parseInput(rawEmail: unknown, rawRole: unknown) {
  const email = normalizeEmail(rawEmail);
  if (!email) throw new UserRoleError("E-mail inválido.");
  if (!isRole(rawRole)) throw new UserRoleError("Papel inválido.");
  return { email, role: rawRole };
}

export async function grantRoleAction(rawEmail: string, rawRole: string): Promise<ActionResult> {
  return runUserRoleAction("grantRole", async () => {
    const { email, role } = parseInput(rawEmail, rawRole);
    const [grantedBy] = await getCurrentUserVerifiedEmails();

    const inserted = await db
      .insert(userRoles)
      .values({ email, role, grantedBy: grantedBy ?? null })
      .onConflictDoNothing()
      .returning({ id: userRoles.id });

    if (inserted.length === 0) throw new UserRoleError("Essa pessoa já tem esse papel.");
  });
}

export async function revokeRoleAction(rawEmail: string, rawRole: string): Promise<ActionResult> {
  return runUserRoleAction("revokeRole", async () => {
    const { email, role } = parseInput(rawEmail, rawRole);

    // Nobody removes their own admin role from the UI: that is how a team locks itself out
    if (role === "admin" && (await getCurrentUserVerifiedEmails()).includes(email)) {
      throw new UserRoleError("Você não pode remover o seu próprio acesso de admin.");
    }

    await db.delete(userRoles).where(and(eq(userRoles.email, email), eq(userRoles.role, role)));
  });
}
