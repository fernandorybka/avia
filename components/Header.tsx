import Link from "next/link";
import { Button } from "./ui/button";
import { UserButton, SignInButton, SignedIn, SignedOut } from "@clerk/nextjs";
import { ThemeToggle } from "./ThemeToggle";
import { PaletteSwitcher } from "./PaletteSwitcher";
import { getCurrentUserPermissions } from "@/lib/authz";
import { AdminNavMenu } from "./AdminNavMenu";
import { MobileNav } from "./MobileNav";
import { navItemClass } from "./nav-styles";

export async function Header() {
  const permissions = await getCurrentUserPermissions();
  const canAccessMerch = permissions.has("merch:sell");
  const canAccessProjects = permissions.has("projects:use");
  const canAccessBordero = permissions.has("bordero:manage");
  const showPaletteSwitcher = permissions.has("appearance:palettes");
  const adminAccess = {
    canManageTemplates: permissions.has("prepared_templates:manage"),
    canManageUsers: permissions.has("users:manage"),
  };
  const canAccessAdmin = adminAccess.canManageTemplates || adminAccess.canManageUsers;

  return (
    <header className="fixed top-0 left-0 right-0 border-b bg-background/80 backdrop-blur-md z-50 print:hidden">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="font-logo font-normal text-[3rem] tracking-tight flex items-baseline gap-1 text-logo drop-shadow-sm hover:opacity-90 transition-opacity">
          avia!
        </Link>
        <nav className="hidden items-center gap-4 md:flex">
          <Link href="/modelos" className={navItemClass}>Modelos</Link>
          <Link href="/cadastros" className={navItemClass}>Cadastros</Link>
          <Link href="/modelos-prontos" className={navItemClass}>Modelos Prontos</Link>
          <Link href="/ajuda" className={navItemClass}>Ajuda</Link>
          {canAccessMerch && (
            <Link href="/merch" className={navItemClass}>Lojinha</Link>
          )}
          {canAccessProjects && (
            <Link href="/projetos" className={navItemClass}>Projetos</Link>
          )}
          {canAccessBordero && (
            <Link href="/bordero" className={navItemClass}>Borderô</Link>
          )}
          {canAccessAdmin && <AdminNavMenu {...adminAccess} />}
          <div className="ml-4 flex items-center gap-4 border-l pl-4 border-border">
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

        <MobileNav canAccessMerch={canAccessMerch} canAccessProjects={canAccessProjects} canAccessBordero={canAccessBordero} {...adminAccess} />
      </div>
    </header>
  );
}
