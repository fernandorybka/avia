import { Suspense } from "react";
import { PaymentTimeline } from "@/components/projects/PaymentTimeline";
import { getOwnedProjectDataForRender } from "@/services/project-services";
import { redirectLegacyProjectUrl } from "@/lib/project-guard";

export default async function ProjectTimelinePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await redirectLegacyProjectUrl(slug);
  const { projectId, data } = await getOwnedProjectDataForRender(slug);

  return (
    <Suspense>
      <PaymentTimeline projectId={projectId} data={data} />
    </Suspense>
  );
}
