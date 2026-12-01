import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Settings2, PackageOpen, FolderTree, Layers, Shirt, Users, type LucideIcon } from "lucide-react";
import { getCurrentUserPermissions } from "@/lib/authz";
import { ADMIN_AREA_PERMISSIONS, type Permission } from "@/lib/permissions";
import { Button } from "@/components/ui/button";

type AdminCard = { title: string; description: string; href: string; icon: LucideIcon; permission: Permission };

const cards: AdminCard[] = [
  {
    title: "Usuários e acessos",
    description: "Defina quem pode usar cada área do avia.",
    href: "/admin/usuarios",
    icon: Users,
    permission: "users:manage",
  },
  {
    title: "Lojinha",
    description: "Registre vendas de camisas e acompanhe o estoque.",
    href: "/merch",
    icon: Shirt,
    permission: "merch:sell",
  },
  {
    title: "Modelos Prontos",
    description: "Faça upload e gerencie os modelos públicos preparados para download.",
    href: "/admin/modelos-prontos",
    icon: PackageOpen,
    permission: "prepared_templates:manage",
  },
  {
    title: "Categorias dos Modelos Prontos",
    description: "Reorganize rapidamente as categorias dos modelos já publicados.",
    href: "/admin/modelos-prontos/categorias",
    icon: FolderTree,
    permission: "prepared_templates:manage",
  },
  {
    title: "Publicação em Lote",
    description: "Analise vários documentos com IA e publique todos de uma vez.",
    href: "/admin/modelos-prontos/lote",
    icon: Layers,
    permission: "prepared_templates:manage",
  },
];

export default async function AdminPage() {
  await connection();
  const permissions = await getCurrentUserPermissions();

  if (!ADMIN_AREA_PERMISSIONS.some((permission) => permissions.has(permission))) {
    notFound();
  }

  const visibleCards = cards.filter((card) => permissions.has(card.permission));

  return (
    <div className="min-h-screen bg-background pb-20 overflow-x-hidden">
      <main className="container mx-auto px-4 pt-28">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center text-primary">
              <Settings2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Admin</h1>
              <p className="text-muted-foreground">Acesse os módulos administrativos disponíveis.</p>
            </div>
          </div>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleCards.map((card) => (
              <div key={card.href} className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
                <div className="inline-flex w-10 h-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <card.icon className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">{card.title}</h2>
                <p className="text-sm text-muted-foreground">{card.description}</p>
                <Button asChild size="sm">
                  <Link href={card.href}>Abrir módulo</Link>
                </Button>
              </div>
            ))}
          </section>
        </div>
      </main>
    </div>
  );
}
