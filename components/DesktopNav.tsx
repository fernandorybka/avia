"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { cn } from "@/lib/utils";
import { isNavItemActive, type NavItem } from "./nav-items";
import { navItemActiveClass, navItemClass } from "./nav-styles";

export function NavLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const active = isNavItemActive(pathname, item);

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(navItemClass, active && navItemActiveClass)}
    >
      {item.label}
    </Link>
  );
}

/** The header's menu groups, split by a thin divider. */
export function DesktopNavGroups({ groups }: { groups: NavItem[][] }) {
  return (
    <>
      {groups.map((group, index) => (
        <Fragment key={group[0].href}>
          {index > 0 && <span aria-hidden className="h-5 w-px bg-border" />}
          <div className="flex items-center gap-1">
            {group.map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </div>
        </Fragment>
      ))}
    </>
  );
}
