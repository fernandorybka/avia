"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/merch", label: "Vender", inventory: false },
  { href: "/merch/products", label: "Estoque", inventory: true },
  { href: "/merch/sales", label: "Vendas", inventory: false },
];

export function MerchNav({ canManageInventory }: { canManageInventory: boolean }) {
  const pathname = usePathname();
  const visibleTabs = tabs.filter((tab) => canManageInventory || !tab.inventory);

  return (
    <nav className={cn("grid gap-1 rounded-xl bg-muted p-1", visibleTabs.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
      {visibleTabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-lg py-2 text-center text-sm font-medium transition-colors",
              active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
