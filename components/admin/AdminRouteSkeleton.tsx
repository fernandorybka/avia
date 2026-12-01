"use client";

import { usePathname } from "next/navigation";
import {
  AdminBatchSkeleton,
  AdminCategoriesSkeleton,
  AdminHomeSkeleton,
  AdminPreparedTemplatesSkeleton,
} from "@/components/PageSkeleton";

/** Fallback for the /admin access gate: the same placeholder the current page's loading.tsx shows. */
export function AdminRouteSkeleton() {
  const pathname = usePathname();
  if (pathname === "/admin/modelos-prontos") return <AdminPreparedTemplatesSkeleton />;
  if (pathname === "/admin/modelos-prontos/lote") return <AdminBatchSkeleton />;
  if (pathname === "/admin/modelos-prontos/categorias") return <AdminCategoriesSkeleton />;
  return <AdminHomeSkeleton />;
}
