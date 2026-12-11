import { AlarmClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_LABELS, type AlertLevel, type DeadlineAlert, type ProjectStatus } from "@/lib/project-deadlines";

const ALERT_STYLES: Record<AlertLevel, string> = {
  soon: "border-border bg-muted text-foreground",
  near: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200",
  close: "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-200",
  imminent: "border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600",
  past: "border-dashed border-border bg-transparent text-muted-foreground",
};

/** "Faltam 12 dias para Relatório", colored by how close it is. */
export function DeadlineBadge({ alert, className }: { alert: Pick<DeadlineAlert, "level" | "text">; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        ALERT_STYLES[alert.level],
        className
      )}
    >
      <AlarmClock className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{alert.text}</span>
    </span>
  );
}

const STATUS_STYLES: Record<ProjectStatus, string> = {
  sem_data: "text-muted-foreground border-dashed",
  em_andamento: "text-emerald-800 border-emerald-300 bg-emerald-50 dark:text-emerald-200 dark:border-emerald-500/40 dark:bg-emerald-500/15",
  terminando: "text-amber-900 border-amber-300 bg-amber-50 dark:text-amber-200 dark:border-amber-500/40 dark:bg-amber-500/15",
  encerrado: "text-muted-foreground bg-muted",
};

export function ProjectStatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium", STATUS_STYLES[status], className)}>
      {PROJECT_STATUS_LABELS[status]}
    </span>
  );
}
