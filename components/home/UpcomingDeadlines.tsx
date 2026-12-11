import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { DeadlineBadge } from "@/components/projects/DeadlineBadges";
import type { UpcomingDeadline } from "@/services/project-sheet-services";

/** Deadlines of every project within the warning window; hidden when there are none. */
export function UpcomingDeadlines({ deadlines }: { deadlines: UpcomingDeadline[] }) {
  if (deadlines.length === 0) return null;

  return (
    <section aria-labelledby="home-deadlines" className="space-y-3">
      <h2 id="home-deadlines" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Próximos prazos
      </h2>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {deadlines.map((deadline) => (
          <li key={`${deadline.projectSlug}-${deadline.name}-${deadline.date}`}>
            <Link
              href={`/projetos/${deadline.projectSlug}/ficha`}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
            >
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block truncate font-medium text-foreground">{deadline.projectName}</span>
                <DeadlineBadge alert={deadline} />
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
