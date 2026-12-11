import Link from "next/link";
import { getProjectAlerts } from "@/services/project-sheet-services";
import { DeadlineBadge } from "./DeadlineBadges";

/** The most pressing deadline of a project, linking to its Ficha; nothing when none is near. */
export async function ProjectAlertPill({ projectId, slug, endDate }: { projectId: string; slug: string; endDate: string | null }) {
  const alerts = await getProjectAlerts(projectId, endDate);
  if (alerts.length === 0) return null;
  const [first, ...rest] = alerts;

  return (
    <Link
      href={`/projetos/${slug}/ficha`}
      className="flex w-fit max-w-full items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <DeadlineBadge alert={first} className="hover:brightness-95" />
      {rest.length > 0 && (
        <span className="shrink-0 text-xs text-muted-foreground hover:text-foreground">
          +{rest.length} {rest.length === 1 ? "prazo" : "prazos"}
        </span>
      )}
    </Link>
  );
}
