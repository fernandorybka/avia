import { cookies } from "next/headers";
import { ProjectSheet } from "@/components/projects/sheet/ProjectSheet";
import { redirectLegacyProjectUrl, requireOwnedProjectBySlugForRender } from "@/lib/project-guard";
import { COLLAPSED_SECTIONS_COOKIE, parseCollapsedSections } from "@/lib/project-sheet-sections";
import { getProjectSheetData } from "@/services/project-sheet-services";

export default async function ProjectSheetPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await redirectLegacyProjectUrl(slug, "/ficha");
  const { project } = await requireOwnedProjectBySlugForRender(slug);
  const [data, cookieStore] = await Promise.all([getProjectSheetData(project), cookies()]);

  return (
    <ProjectSheet
      projectId={project.id}
      data={data}
      collapsed={parseCollapsedSections(cookieStore.get(COLLAPSED_SECTIONS_COOKIE)?.value)}
    />
  );
}
