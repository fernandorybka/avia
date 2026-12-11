import { BudgetItemsView } from "@/components/projects/BudgetItemsView";
import { getOwnedProjectDataForRender } from "@/services/project-services";
import { redirectLegacyProjectUrl } from "@/lib/project-guard";

export default async function ProjectBudgetItemsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await redirectLegacyProjectUrl(slug, "/rubricas");
  const { projectId, data } = await getOwnedProjectDataForRender(slug);

  return <BudgetItemsView projectId={projectId} data={data} />;
}
