import { ProjectList } from "@/components/projects/ProjectList";
import { ProjectsHeading } from "@/components/projects/ProjectsHeading";
import { TagColorsProvider } from "@/components/TagColors";
import { requireProjectManager } from "@/lib/project-guard";
import { getOwnedProjects } from "@/services/project-services";
import { getTagColors } from "@/services/template-services";

export default async function ProjectsPage() {
  const userId = await requireProjectManager();
  const [projects, tagColors] = await Promise.all([getOwnedProjects(userId), getTagColors(userId)]);

  return (
    <TagColorsProvider initialColors={tagColors}>
      <ProjectsHeading />
      <ProjectList projects={projects} />
    </TagColorsProvider>
  );
}
