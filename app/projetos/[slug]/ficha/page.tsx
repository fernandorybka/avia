import { ProjectSheet } from "@/components/projects/sheet/ProjectSheet";
import { redirectLegacyProjectUrl, requireOwnedProjectBySlugForRender } from "@/lib/project-guard";
import { getProjectSheetData } from "@/services/project-sheet-services";

export default async function ProjectSheetPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await redirectLegacyProjectUrl(slug, "/ficha");
  const { project } = await requireOwnedProjectBySlugForRender(slug);
  const data = await getProjectSheetData(project);

  return <ProjectSheet projectId={project.id} data={data} />;
}
