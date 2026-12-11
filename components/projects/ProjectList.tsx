"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TagBadge } from "@/components/TagColors";
import { PROJECT_STATUS_LABELS, type ProjectStatus } from "@/lib/project-deadlines";
import { cn } from "@/lib/utils";
import { createProjectAction } from "@/services/project-actions";
import { ProjectStatusBadge } from "./DeadlineBadges";
import type { ProjectListItem } from "@/services/project-services";

function NewProjectForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex gap-2 rounded-2xl border border-dashed p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        startTransition(async () => {
          const result = await createProjectAction(name);
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          router.push(`/projetos/${result.data.slug}/orcamento`);
        });
      }}
    >
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nome do novo projeto" maxLength={150} />
      <Button type="submit" size="lg" disabled={pending || !name.trim()}>
        <Plus />
        Criar
      </Button>
    </form>
  );
}

const STATUS_ORDER: ProjectStatus[] = ["em_andamento", "terminando", "encerrado", "sem_data"];

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

export function ProjectList({ projects }: { projects: ProjectListItem[] }) {
  const [status, setStatus] = useState<ProjectStatus | null>(null);
  const [tag, setTag] = useState<string | null>(null);

  const statuses = STATUS_ORDER.filter((option) => projects.some((project) => project.status === option));
  const tags = [...new Set(projects.flatMap((project) => project.tags))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const showFilters = projects.length > 1 && (statuses.length > 1 || tags.length > 0);
  const visible = projects.filter(
    (project) => (status === null || project.status === status) && (tag === null || project.tags.includes(tag))
  );

  return (
    <div className="space-y-4">
      <NewProjectForm />
      {showFilters && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar projetos">
          <FilterChip active={status === null && tag === null} onClick={() => { setStatus(null); setTag(null); }}>
            Todos
          </FilterChip>
          {statuses.length > 1 &&
            statuses.map((option) => (
              <FilterChip key={option} active={status === option} onClick={() => setStatus(status === option ? null : option)}>
                {PROJECT_STATUS_LABELS[option]}
              </FilterChip>
            ))}
          {tags.length > 0 && <span className="mx-1 h-4 w-px bg-border" aria-hidden />}
          {tags.map((option) => (
            <FilterChip key={option} active={tag === option} onClick={() => setTag(tag === option ? null : option)}>
              {option}
            </FilterChip>
          ))}
        </div>
      )}
      {projects.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          Nenhum projeto ainda. Crie o primeiro e suba a planilha de orçamento.
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">Nenhum projeto com esse filtro.</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
          {visible.map((project) => (
            <li key={project.id}>
              <Link
                href={project.hasBudget ? `/projetos/${project.slug}` : `/projetos/${project.slug}/orcamento`}
                className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block truncate font-medium text-foreground">{project.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {project.status !== "sem_data" && <ProjectStatusBadge status={project.status} />}
                    {project.tags.map((projectTag) => (
                      <TagBadge key={projectTag} tag={projectTag} variant="secondary" tone="soft">
                        {projectTag}
                      </TagBadge>
                    ))}
                    {!project.hasBudget && <span>Sem orçamento ainda</span>}
                  </span>
                </span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
