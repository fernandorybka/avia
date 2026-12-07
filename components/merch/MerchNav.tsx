"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Package, Receipt, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/merch", label: "Vender", icon: ShoppingBag, inventory: false },
  { href: "/merch/products", label: "Estoque", icon: Package, inventory: true },
  { href: "/merch/sales", label: "Vendas", icon: Receipt, inventory: false },
];

/** Same underlined tabs as a project's (components/projects/ProjectHeader.tsx) and the Borderô's. */
export function MerchNav({ canManageInventory }: { canManageInventory: boolean }) {
  const pathname = usePathname();
  const visibleTabs = tabs.filter((tab) => canManageInventory || !tab.inventory);

  return (
    <nav className="-mx-1 flex gap-4 overflow-x-auto border-b border-border px-1 [scrollbar-width:none]">
      {visibleTabs.map((tab) => {
        const active = pathname === tab.href;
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
