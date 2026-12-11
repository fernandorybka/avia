import Link from "next/link";
import { Button } from "./ui/button";
import { UserButton, SignInButton, SignedIn, SignedOut } from "@clerk/nextjs";
import { ThemeToggle } from "./ThemeToggle";
import { PaletteSwitcher } from "./PaletteSwitcher";
import { getCurrentUserPermissions } from "@/lib/authz";
import { MobileNav } from "./MobileNav";
import { DesktopNavGroups, NavLink } from "./DesktopNav";
import { HELP_ITEM, navGroups, type NavAccess } from "./nav-items";

export async function Header() {
  const permissions = await getCurrentUserPermissions();
  const showPaletteSwitcher = permissions.has("appearance:palettes");
  const access: NavAccess = {
    canAccessMerch: permissions.has("merch:sell"),
    canAccessProjects: permissions.has("projects:use"),
    canAccessBordero: permissions.has("bordero:manage"),
    canAccessAdmin: permissions.has("prepared_templates:manage") || permissions.has("users:manage"),
  };
  const groups = navGroups(access);

  return (
    <header className="fixed top-0 left-0 right-0 border-b bg-background/80 backdrop-blur-md z-50 print:hidden">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="font-logo font-normal text-[3rem] tracking-tight flex items-baseline gap-1 text-logo drop-shadow-sm hover:opacity-90 transition-opacity">
          avia!
        </Link>
        <nav className="hidden items-center gap-3 md:flex">
          <DesktopNavGroups groups={groups} />
          <div className="ml-2 flex items-center gap-4 border-l pl-4 border-border">
            <NavLink item={HELP_ITEM} />
            {showPaletteSwitcher && <PaletteSwitcher />}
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
        </nav>

        <MobileNav groups={groups} />
      </div>
    </header>
  );
}
