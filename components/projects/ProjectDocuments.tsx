"use client";

import Link from "next/link";
import { TemplateCard } from "@/components/TemplateCard";
import { UploadTemplate } from "@/components/UploadTemplate";
import { TagBadge, TagColorsProvider } from "@/components/TagColors";
import type { ProjectDocumentsData } from "@/services/project-documents-services";

const LINK = "font-medium text-foreground underline underline-offset-4 hover:text-primary";

function Tags({ tags }: { tags: string[] }) {
  return tags.map((tag) => (
    <TagBadge key={tag} tag={tag} variant="secondary" tone="soft">
      {tag}
    </TagBadge>
  ));
}

/** The model cards of Documentos, only those sharing a tag with the project. */
export function ProjectDocuments({ projectSlug, data }: { projectSlug: string; data: ProjectDocumentsData }) {
  const { projectTags, templates } = data;
  const fichaHref = `/projetos/${projectSlug}/ficha`;

  // ?projeto= makes the model's back link return here
  const modelHref = (templateSlug: string) => `/documentos/${templateSlug}?projeto=${encodeURIComponent(projectSlug)}`;

  return (
    <TagColorsProvider initialColors={data.tagColors}>
      <section className="space-y-4">
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-foreground">
            Modelos do projeto
            {templates.length > 0 && (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                {templates.length} {templates.length === 1 ? "modelo" : "modelos"}
              </span>
            )}
          </h2>
          {projectTags.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              Seus modelos de Documentos com {projectTags.length === 1 ? "a etiqueta" : "alguma das etiquetas"}
              <Tags tags={projectTags} />
            </p>
          )}
        </div>

        {projectTags.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            Este projeto ainda não tem etiquetas.{" "}
            <Link href={fichaHref} className={LINK}>
              Ponha uma na Ficha
            </Link>{" "}
            (como &quot;PNAB 2026&quot;) e os modelos de Documentos com a mesma etiqueta aparecem aqui.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <UploadTemplate allAvailableTags={data.allTemplateTags} project={{ slug: projectSlug, tags: projectTags }} />
            {templates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                allAvailableTags={data.allTemplateTags}
                href={modelHref(template.slug)}
              />
            ))}
            {templates.length === 0 && (
              <p className="flex items-center rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                <span>
                  Nenhum modelo com essa etiqueta ainda. Envie um aqui ou, em{" "}
                  <Link href="/documentos" className={LINK}>
                    Documentos
                  </Link>
                  , ponha a etiqueta nos modelos que servem a este projeto.
                </span>
              </p>
            )}
          </div>
        )}
      </section>
    </TagColorsProvider>
  );
}
