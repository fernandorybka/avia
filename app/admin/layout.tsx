import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { canAny } from "@/lib/authz";
import { ADMIN_AREA_PERMISSIONS } from "@/lib/permissions";
import { AdminRouteSkeleton } from "@/components/admin/AdminRouteSkeleton";

/*
 * Safety net for everything under /admin: nothing renders without an admin-area permission,
 * even a page that forgets its own check. Each page still checks the specific permission it needs.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AdminRouteSkeleton />}>
      <AdminAccessGate>{children}</AdminAccessGate>
    </Suspense>
  );
}

async function AdminAccessGate({ children }: { children: React.ReactNode }) {
  await connection();
  if (!(await canAny(...ADMIN_AREA_PERMISSIONS))) {
    notFound();
  }
  return <>{children}</>;
}
