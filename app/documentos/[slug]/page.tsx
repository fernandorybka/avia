import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TemplateForm } from "@/components/TemplateForm";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getTemplateWithDetails } from "@/services/template-services";
import { isProjectSlug } from "@/lib/slug";
import { can } from "@/lib/authz";
import { getOwnedProjects } from "@/services/project-services";

type ModeloPageProps = {
  params: Promise<{ slug: string }>;
  /** From a project's Documentos tab: `projeto` is where "back" goes. */
  searchParams: Promise<{ projeto?: string | string[] }>;
};

export default async function ModeloPage({ params, searchParams }: ModeloPageProps) {
  await connection();
  const { userId } = await auth();

  if (!userId) {
    notFound();
  }

  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const projectSlug = typeof query.projeto === "string" && isProjectSlug(query.projeto) ? query.projeto : null;

  const [result, projectOptions] = await Promise.all([
    getTemplateWithDetails(slug, userId),
    // Projects fill the model's PROJETO_* and PROPONENTE_* fields; only for who uses projects
    can("projects:use").then((allowed) =>
      allowed ? getOwnedProjects(userId).then((list) => list.map(({ id, slug, name }) => ({ id, slug, name }))) : []
    ),
  ]);

  if (!result) {
    notFound();
  }

  const { template, placeholders, pastGenerations, groupOrder } = result;
  const initialProjectId = projectOptions.find((project) => project.slug === projectSlug)?.id ?? null;

  return (
    <div className="min-h-screen pb-20">
      <main className="container mx-auto px-4 pt-28">
        <div className="mx-auto mb-4 w-full max-w-2xl">
          <Link
            href={projectSlug ? `/projetos/${projectSlug}/documentos` : "/documentos"}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            {projectSlug ? "Voltar ao projeto" : "Documentos"}
          </Link>
        </div>
        <TemplateForm 
          templateId={template.id} 
          templateName={template.name} 
          placeholders={placeholders} 
          pastGenerations={pastGenerations}
          groupOrder={groupOrder}
          projects={projectOptions}
          initialProjectId={initialProjectId}
          titleAction={<FavoriteButton kind="template" targetId={template.id} />}
        />
      </main>
    </div>
  );
}
