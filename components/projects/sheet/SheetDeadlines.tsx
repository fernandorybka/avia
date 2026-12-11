"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDeleteButton, EditableCell } from "@/components/shared/editable";
import { deadlineAlert, END_MILESTONE_NAME, projectStatus } from "@/lib/project-deadlines";
import { formatPaymentDate } from "@/lib/projects";
import { cn } from "@/lib/utils";
import {
  addMilestoneAction,
  deleteMilestoneAction,
  updateMilestoneAction,
  updateProjectDetailAction,
} from "@/services/project-sheet-actions";
import type { ProjectSheetData } from "@/services/project-sheet-services";
import { DeadlineBadge, ProjectStatusBadge } from "../DeadlineBadges";
import { DateField, INLINE_FIELD, ROW_DELETE, SheetSection, runWithToast } from "./shared";

export function SheetDeadlines({ projectId, data }: { projectId: string; data: ProjectSheetData }) {
  const id = useId();
  const { endDate } = data.details;
  const endAlert = endDate ? deadlineAlert({ name: END_MILESTONE_NAME, date: endDate, isEnd: true }, data.today) : null;

  return (
    <SheetSection
      section="prazos"
      title="Prazos"
      description="Avisamos no projeto e na página inicial a partir de 30 dias antes de cada data."
    >
      <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-3 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
        <label htmlFor={`${id}-end`} className="pt-1.5 text-sm text-muted-foreground">
          {END_MILESTONE_NAME}
        </label>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <DateField
              id={`${id}-end`}
              value={endDate}
              onSave={(next) => updateProjectDetailAction(projectId, "endDate", next)}
            />
            <ProjectStatusBadge status={projectStatus(endDate, data.today)} />
            {endAlert && <DeadlineBadge alert={endAlert} />}
          </div>
          <p className="px-2 text-xs text-muted-foreground">Define o status: em andamento, terminando (últimos 30 dias) ou encerrado.</p>
        </div>
      </div>

      {data.milestones.length > 0 && (
        <ul className="space-y-0.5">
          {data.milestones.map((milestone) => {
            const alert = deadlineAlert({ ...milestone, isEnd: false }, data.today);
            const passed = milestone.date < data.today;
            return (
              <li key={milestone.id} className="group/row flex flex-wrap items-center gap-x-2 gap-y-1">
                <EditableCell
                  value={milestone.name}
                  aria-label={`Nome do marco ${milestone.name}`}
                  maxLength={120}
                  className={cn("min-w-40 flex-1 text-sm", passed && "text-muted-foreground")}
                  onSave={(name) => updateMilestoneAction(projectId, milestone.id, { name })}
                />
                <DateField
                  value={milestone.date}
                  aria-label={`Data de ${milestone.name}`}
                  required
                  onSave={(date) => updateMilestoneAction(projectId, milestone.id, { date })}
                />
                {alert ? (
                  <DeadlineBadge alert={alert} />
                ) : (
                  passed && <span className="text-xs text-muted-foreground">em {formatPaymentDate(milestone.date)}</span>
                )}
                <ConfirmDeleteButton
                  className={ROW_DELETE}
                  label={`Excluir o marco ${milestone.name}`}
                  onConfirm={() => runWithToast(() => deleteMilestoneAction(projectId, milestone.id))}
                />
              </li>
            );
          })}
        </ul>
      )}

      <NewMilestoneForm projectId={projectId} />
    </SheetSection>
  );
}

function NewMilestoneForm({ projectId }: { projectId: string }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="flex flex-wrap items-center gap-x-2 gap-y-1"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        const ok = await runWithToast(() => addMilestoneAction(projectId, name, date));
        setSaving(false);
        if (ok) {
          setName("");
          setDate("");
        }
      }}
    >
      <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <Input
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-label="Nome do novo marco"
        placeholder="Novo marco, como Relatório final ou Estreia"
        maxLength={120}
        className={cn(INLINE_FIELD, "min-w-48 flex-1")}
      />
      <Input
        type="date"
        value={date}
        onChange={(event) => setDate(event.target.value)}
        aria-label="Data do novo marco"
        data-empty={date === ""}
        className={cn(INLINE_FIELD, "w-auto data-[empty=true]:not-focus:text-muted-foreground/60")}
      />
      {(name.trim() || date) && (
        <Button type="submit" size="sm" disabled={saving || !name.trim() || !date}>
          Adicionar
        </Button>
      )}
    </form>
  );
}
