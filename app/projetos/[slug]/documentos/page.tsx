import { ProjectDocuments } from "@/components/projects/ProjectDocuments";
import { redirectLegacyProjectUrl, requireOwnedProjectBySlugForRender } from "@/lib/project-guard";
import { getProjectDocumentsData } from "@/services/project-documents-services";

export default async function ProjectDocumentsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await redirectLegacyProjectUrl(slug, "/documentos");
  const { project } = await requireOwnedProjectBySlugForRender(slug);
  const data = await getProjectDocumentsData(project);

  return <ProjectDocuments projectSlug={project.slug} data={data} />;
}
