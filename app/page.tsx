import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { FileText, FolderKanban, LifeBuoy, PackageOpen, Shirt, Ticket, Users } from "lucide-react";
import { AreaCard } from "@/components/home/AreaCard";
import { Greeting } from "@/components/home/Greeting";
import { LoadingRegion, Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { getCurrentUserPermissions } from "@/lib/authz";
import { formatPrice } from "@/lib/money";
import { getHomeStats } from "@/services/home-services";
import { getFavorites } from "@/services/favorite-services";
import { FavoritesSection } from "@/components/favorites/FavoritesSection";

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

// The logo and greeting render at once; the areas depend on the person's permissions and stream in
export default function HomePage() {
  return (
    <div className="min-h-screen pb-20 overflow-x-hidden">
      <main className="container mx-auto px-4 pt-16">
        <section className="relative flex justify-center py-10 sm:py-14">
          {/* Decorative background glows */}
          <div className="absolute top-1/2 left-1/2 -z-10 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl sm:h-[560px] sm:w-[560px]" />
          <div className="absolute top-0 left-1/4 -z-10 h-[220px] w-[220px] rounded-full bg-[#ff3939]/10 blur-3xl sm:h-[300px] sm:w-[300px]" />
          <h1 className="font-logo font-normal text-7xl sm:text-9xl md:text-[10rem] tracking-tight text-[#ff3939] drop-shadow-sm transition-all duration-500 hover:scale-105 select-none">
            avia!
          </h1>
        </section>

        <div className="mx-auto max-w-5xl space-y-8">
          <div className="space-y-1">
            <Greeting />
            <p className="text-muted-foreground">O que vamos resolver hoje?</p>
          </div>

          <Suspense fallback={<HomeAreasSkeleton />}>
            <HomeAreas />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function HomeAreas() {
  await connection();
  const { userId } = await auth();
  if (!userId) return null;

  const permissions = await getCurrentUserPermissions();
  const canSell = permissions.has("merch:sell");
  const canUseProjects = permissions.has("projects:use");
  const canUseBordero = permissions.has("bordero:manage");
  const canManageUsers = permissions.has("users:manage");
  const canManageTemplates = permissions.has("prepared_templates:manage");

  const [stats, favorites] = await Promise.all([
    getHomeStats(userId, { projects: canUseProjects, merch: canSell, bordero: canUseBordero }),
    getFavorites(userId),
  ]);
  const hasRoleAreas = canSell || canUseProjects || canUseBordero;

  return (
    <div className="space-y-8">
      <FavoritesSection favorites={favorites} />

      {hasRoleAreas && (
        <section aria-labelledby="home-role-areas" className="space-y-3">
          <h2 id="home-role-areas" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Suas áreas
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {stats.merchToday && (
              <AreaCard
                icon={Shirt}
                title="Lojinha"
                description="Venda de camisas da banda e controle do estoque."
                stat={{
                  value: String(stats.merchToday.count),
                  label:
                    stats.merchToday.count > 0
                      ? `${plural(stats.merchToday.count, "venda hoje", "vendas hoje")} · ${formatPrice(stats.merchToday.revenue)}`
                      : "vendas hoje",
                }}
                actions={[
                  { href: "/merch", label: "Vender", primary: true },
                  { href: "/merch/sales", label: "Ver vendas" },
                ]}
              />
            )}
            {stats.projects !== null && (
              <AreaCard
                icon={FolderKanban}
                title="Projetos"
                description="Orçamento, pagamentos e documentos dos seus projetos culturais."
                stat={{ value: String(stats.projects), label: plural(stats.projects, "projeto", "projetos") }}
                actions={[
                  { href: "/projetos", label: stats.projects > 0 ? "Abrir projetos" : "Criar projeto", primary: true },
                  { href: "/projetos/tipos", label: "Tipos de pagamento" },
                ]}
              />
            )}
            {stats.bordero !== null && (
              <AreaCard
                icon={Ticket}
                title="Borderô"
                description="Público e bilheteria de cada apresentação, e o histórico dos espetáculos."
                stat={{ value: String(stats.bordero), label: plural(stats.bordero, "apresentação registrada", "apresentações registradas") }}
                actions={[
                  { href: "/bordero", label: "Abrir borderô", primary: true },
                  { href: "/bordero/analise", label: "Análise" },
                ]}
              />
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="home-documents" className="space-y-3">
        <h2 id="home-documents" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Documentos
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AreaCard
            icon={FileText}
            title="Modelos"
            description={
              stats.templates > 0
                ? "Seus modelos .docx, prontos para gerar documentos."
                : "Envie um .docx com campos como ##NOME## e gere documentos em segundos."
            }
            stat={
              stats.templates > 0
                ? { value: String(stats.templates), label: plural(stats.templates, "modelo", "modelos") }
                : undefined
            }
            actions={[{ href: "/modelos", label: stats.templates > 0 ? "Abrir modelos" : "Enviar primeiro modelo", primary: true }]}
          />
          <AreaCard
            icon={Users}
            title="Cadastros"
            description={
              stats.cadastros > 0
                ? "Pessoas, shows e locais que preenchem seus modelos."
                : "Guarde dados de pessoas, shows e locais para não digitar de novo."
            }
            stat={
              stats.cadastros > 0
                ? { value: String(stats.cadastros), label: plural(stats.cadastros, "cadastro", "cadastros") }
                : undefined
            }
            actions={[{ href: "/cadastros", label: "Abrir cadastros" }]}
          />
          <AreaCard
            icon={PackageOpen}
            title="Modelos Prontos"
            description="Modelos de editais já preparados, para baixar e usar."
            actions={[{ href: "/modelos-prontos", label: "Ver biblioteca" }]}
          />
        </div>
      </section>

      {(canManageUsers || canManageTemplates) && (
        <section aria-labelledby="home-admin" className="space-y-3">
          <h2 id="home-admin" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Admin
          </h2>
          <nav className="flex flex-wrap gap-2">
            {canManageUsers && <AdminLink href="/admin/usuarios">Usuários e acessos</AdminLink>}
            {canManageTemplates && <AdminLink href="/admin/modelos-prontos">Modelos Prontos</AdminLink>}
            {canManageTemplates && <AdminLink href="/admin/modelos-prontos/lote">Publicação em lote</AdminLink>}
            {canManageTemplates && <AdminLink href="/admin/modelos-prontos/categorias">Categorias</AdminLink>}
          </nav>
        </section>
      )}

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LifeBuoy className="size-4" aria-hidden />
        Primeira vez por aqui?{" "}
        <Link href="/ajuda" className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
          Veja como funciona
        </Link>
      </p>
    </div>
  );
}

function AdminLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-lg border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10"
    >
      {children}
    </Link>
  );
}

function HomeAreasSkeleton() {
  return (
    <LoadingRegion className="space-y-8">
      <div className="space-y-3">
        <SkeletonText size="sm" className="w-28" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
              <div className="flex gap-3">
                <Skeleton className="size-10 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <SkeletonText size="lg" className="w-32" />
                  <SkeletonText size="sm" className="w-full" />
                </div>
              </div>
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </LoadingRegion>
  );
}
