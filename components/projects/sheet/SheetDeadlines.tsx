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
import { DateField, FIELD_INPUT, SheetSection, runWithToast } from "./shared";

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
      <div className="space-y-2 rounded-xl border border-dashed p-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label htmlFor={`${id}-end`} className="text-sm font-medium text-foreground">
            {END_MILESTONE_NAME}
          </label>
          <DateField
            id={`${id}-end`}
            value={endDate}
            onSave={(next) => updateProjectDetailAction(projectId, "endDate", next)}
          />
          <ProjectStatusBadge status={projectStatus(endDate, data.today)} />
          {endAlert && <DeadlineBadge alert={endAlert} />}
        </div>
        <p className="text-xs text-muted-foreground">Define o status do projeto: em andamento, terminando (últimos 30 dias) ou encerrado.</p>
      </div>

      {data.milestones.length > 0 && (
        <ul className="divide-y">
          {data.milestones.map((milestone) => {
            const alert = deadlineAlert({ ...milestone, isEnd: false }, data.today);
            const passed = milestone.date < data.today;
            return (
              <li key={milestone.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2">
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
  const id = useId();
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="flex flex-wrap items-end gap-2"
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
      <div className="min-w-48 flex-1">
        <label htmlFor={`${id}-name`} className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Novo marco
        </label>
        <Input
          id={`${id}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Relatório final, Estreia"
          maxLength={120}
          className={FIELD_INPUT}
        />
      </div>
      <div>
        <label htmlFor={`${id}-date`} className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Data
        </label>
        <Input
          id={`${id}-date`}
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="h-9 w-auto"
        />
      </div>
      <Button type="submit" variant="outline" disabled={saving || !name.trim() || !date}>
        <Plus />
        Adicionar
      </Button>
    </form>
  );
}
