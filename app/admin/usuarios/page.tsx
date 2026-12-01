import { asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Users } from "lucide-react";
import { db } from "@/db";
import { userRoles } from "@/db/schema";
import { can, getEnvAdminEmails } from "@/lib/authz";
import { UserRolesEditor, type UserRow } from "@/components/admin/UserRolesEditor";

export default async function AdminUsersPage() {
  await connection();
  if (!(await can("users:manage"))) {
    notFound();
  }

  const rows = await db
    .select({ email: userRoles.email, role: userRoles.role })
    .from(userRoles)
    .orderBy(asc(userRoles.email), asc(userRoles.role));

  const byEmail = new Map<string, UserRow>();
  for (const email of getEnvAdminEmails()) {
    byEmail.set(email, { email, roles: [], envAdmin: true });
  }
  for (const row of rows) {
    const entry = byEmail.get(row.email) ?? { email: row.email, roles: [], envAdmin: false };
    entry.roles.push(row.role);
    byEmail.set(row.email, entry);
  }
  const users = [...byEmail.values()].sort((a, b) => a.email.localeCompare(b.email));

  return (
    <div className="min-h-screen bg-background pb-20 overflow-x-hidden">
      <main className="container mx-auto px-4 pt-28">
        <div className="max-w-3xl mx-auto space-y-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Usuários e acessos</h1>
              <p className="text-muted-foreground">
                Dê papéis por e-mail. A pessoa precisa entrar no avia com esse e-mail, já verificado.
              </p>
            </div>
          </div>

          <UserRolesEditor users={users} />
        </div>
      </main>
    </div>
  );
}
