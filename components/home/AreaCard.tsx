import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AreaAction = { href: string; label: string; primary?: boolean };

/** One area of the app on the home page: what it is, one live number when there is one, and where to go. */
export function AreaCard({
  icon: Icon,
  title,
  description,
  stat,
  actions,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  stat?: { value: string; label: string };
  actions: AreaAction[];
}) {
  return (
    <article className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 space-y-1">
          <h2 className="text-lg font-semibold leading-tight text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
      </div>

      {stat && (
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-bold tabular-nums tracking-tight text-foreground">{stat.value}</span>
          <span className="text-sm text-muted-foreground">{stat.label}</span>
        </p>
      )}

      <div className={cn("mt-auto flex flex-wrap gap-2", !stat && "pt-1")}>
        {actions.map((action) => (
          <Button key={action.href} asChild size="sm" variant={action.primary ? "default" : "outline"}>
            <Link href={action.href}>{action.label}</Link>
          </Button>
        ))}
      </div>
    </article>
  );
}
