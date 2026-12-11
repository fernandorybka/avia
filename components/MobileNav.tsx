"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { UserButton, SignInButton, SignedIn, SignedOut } from "@clerk/nextjs";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { HELP_ITEM, isNavItemActive, type NavItem } from "./nav-items";

const linkClass = "rounded-md px-3 py-2 font-medium transition-colors hover:bg-primary/10 hover:text-primary";
const activeLinkClass = "bg-primary/10 text-primary";

export function MobileNav({ groups }: { groups: NavItem[][] }) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!isOpen) return;

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [isOpen]);

  const renderLink = (item: NavItem, className?: string) => {
    const active = isNavItemActive(pathname, item);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setIsOpen(false)}
        aria-current={active ? "page" : undefined}
        className={cn(linkClass, active && activeLinkClass, className)}
      >
        {item.label}
      </Link>
    );
  };

  return (
    <div className="md:hidden">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={isOpen ? "Fechar menu" : "Abrir menu"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((value) => !value)}
      >
        {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>

      <button
        type="button"
        aria-label="Fechar menu"
        onClick={() => setIsOpen(false)}
        className={cn(
          "fixed inset-0 top-16 z-40 bg-foreground/10 transition-opacity duration-200",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      />

      <div
        className={cn(
          "fixed inset-x-0 top-16 z-50 border-b bg-background/95 backdrop-blur-md transition-all duration-200",
          isOpen ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
        )}
      >
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-col gap-2">
            {groups.map((group, index) => (
              <div key={group[0].href} className={cn("flex flex-col gap-2", index > 0 && "border-t pt-2")}>
                {group.map((item) => renderLink(item))}
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3">
            {renderLink(HELP_ITEM)}
            <div className="flex items-center gap-4">
              <ThemeToggle />
              <SignedIn>
                <UserButton afterSignOutUrl="/" />
              </SignedIn>
              <SignedOut>
                <SignInButton mode="modal">
                  <Button variant="default">Entrar</Button>
                </SignInButton>
              </SignedOut>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
