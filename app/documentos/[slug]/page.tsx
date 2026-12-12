import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TemplateForm } from "@/components/TemplateForm";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getTemplateWithDetails } from "@/services/template-services";
import { isProjectSlug } from "@/lib/slug";
import { ProjectAccessError, requireOwnedProjectBySlugForRender } from "@/lib/project-guard";
import { projectTemplateTargetId } from "@/lib/favorites";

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

  const [result, project] = await Promise.all([
    getTemplateWithDetails(slug, userId),
    // Arriving from a project's Documentos tab: its data fills the PROJETO_* and PROPONENTE_* fields.
    // Not their project, or no access to projects: the model is used without one.
    projectSlug
      ? requireOwnedProjectBySlugForRender(projectSlug).then(
          ({ project }) => ({ id: project.id, name: project.name }),
          (error: unknown) => {
            if (error instanceof ProjectAccessError) return null;
            throw error;
          }
        )
      : null,
  ]);

  if (!result) {
    notFound();
  }

  const { template, placeholders, pastGenerations, groupOrder } = result;

  return (
    <div className="min-h-screen pb-20">
      <main className="container mx-auto px-4 pt-28">
        <div className="mx-auto mb-4 w-full max-w-2xl">
          <Link
            href={project && projectSlug ? `/projetos/${projectSlug}/documentos` : "/documentos"}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
            {project ? "Voltar ao projeto" : "Documentos"}
          </Link>
        </div>
        <TemplateForm 
          templateId={template.id} 
          templateName={template.name} 
          placeholders={placeholders} 
          pastGenerations={pastGenerations}
          groupOrder={groupOrder}
          project={project}
          titleAction={<FavoriteButton
              // Inside a project the star pins this model with the project, a favorite of its own
              {...(project
                ? { kind: "project-template" as const, targetId: projectTemplateTargetId(project.id, template.id) }
                : { kind: "template" as const, targetId: template.id })}
            />}
        />
      </main>
    </div>
  );
}
