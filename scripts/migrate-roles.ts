// One-off move to RBAC (Dec 2026): copies the old access lists into user_roles.
//   merch_members          -> merch_manager (they could sell and edit stock before)
//   PROJECT_MANAGER_EMAILS -> project_manager
//   ADMIN_EMAILS           -> admin (the env list also keeps working as a break-glass admin)
// Run after `npx drizzle-kit push` with: npx tsx scripts/migrate-roles.ts — safe to run twice.
import "dotenv/config";

import { db } from "../db";
import { merchMembers, userRoles } from "../db/schema";
import { parseEmailList, type Role } from "../lib/permissions";

async function main() {
  const members = await db.select({ email: merchMembers.email }).from(merchMembers);

  const grants: { email: string; role: Role }[] = [
    ...members.map((member) => ({ email: member.email.toLowerCase(), role: "merch_manager" as const })),
    ...[...parseEmailList(process.env.PROJECT_MANAGER_EMAILS)].map((email) => ({ email, role: "project_manager" as const })),
    ...[...parseEmailList(process.env.ADMIN_EMAILS)].map((email) => ({ email, role: "admin" as const })),
  ];

  if (grants.length === 0) {
    console.log("Nothing to migrate.");
    return;
  }

  const inserted = await db.insert(userRoles).values(grants).onConflictDoNothing().returning({ id: userRoles.id });
  console.log(`Granted ${inserted.length} new role(s) out of ${grants.length} (the rest already existed).`);
  console.log("Next: remove PROJECT_MANAGER_EMAILS from the env and merchMembers from db/schema.ts, then push again.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
