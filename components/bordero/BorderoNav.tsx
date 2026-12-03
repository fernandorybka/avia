"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartColumn, ListOrdered } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/bordero", label: "Apresentações", icon: ListOrdered },
  { href: "/bordero/analise", label: "Análise", icon: ChartColumn },
];
// /bordero/importar has no tab on purpose: it's reached from the empty Apresentações screen or by URL

/** Same underlined tabs as a project's (components/projects/ProjectHeader.tsx). */
export function BorderoNav() {
  const pathname = usePathname();

  return (
    <nav className="-mx-1 flex gap-4 overflow-x-auto border-b border-border px-1 [scrollbar-width:none] print:hidden">
      {tabs.map((tab) => {
        const active =
          tab.href === "/bordero" ? pathname === "/bordero" || /^\/bordero\/[0-9a-f-]{36}$/.test(pathname) : pathname === tab.href;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative -mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 pb-3 pt-3 text-sm font-medium transition-colors",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground"
            )}
          >
            <Icon
              className={cn("size-4 transition-colors", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")}
            />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Placeholder for the access gate: tab bar plus a tab body. */
export function BorderoSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-11 border-b" />
      <BorderoBodySkeleton />
    </div>
  );
}

/** Placeholder for a tab's content while its data streams in. */
export function BorderoBodySkeleton() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="h-20 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      {[0, 1, 2].map((index) => (
        <div key={index} className="h-32 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
