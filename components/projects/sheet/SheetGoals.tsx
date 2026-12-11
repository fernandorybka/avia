"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDeleteButton, EditableCell } from "@/components/shared/editable";
import { cn } from "@/lib/utils";
import { addGoalAction, deleteGoalAction, updateGoalAction } from "@/services/project-sheet-actions";
import type { GoalView } from "@/services/project-sheet-services";
import { FIELD_INPUT, SheetSection, runWithToast } from "./shared";

export function SheetGoals({ projectId, goals }: { projectId: string; goals: GoalView[] }) {
  // Ticking shows at once; the server's order (done ones last) arrives with the refresh
  const [optimisticGoals, setDone] = useOptimistic(goals, (current, change: { id: string; done: boolean }) =>
    current.map((goal) => (goal.id === change.id ? { ...goal, done: change.done } : goal))
  );
  const [, startTransition] = useTransition();
  const doneCount = optimisticGoals.filter((goal) => goal.done).length;

  return (
    <SheetSection
      title={
        <>
          Objetivos e metas
          {optimisticGoals.length > 0 && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {doneCount} de {optimisticGoals.length} concluídos
            </span>
          )}
        </>
      }
    >
      {optimisticGoals.length > 0 && (
        <ul className="space-y-1">
          {optimisticGoals.map((goal) => (
            <li key={goal.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={goal.done}
                aria-label={goal.done ? `Reabrir: ${goal.text}` : `Concluir: ${goal.text}`}
                className="size-4 shrink-0 accent-primary"
                onChange={(event) => {
                  const done = event.target.checked;
                  startTransition(async () => {
                    setDone({ id: goal.id, done });
                    await runWithToast(() => updateGoalAction(projectId, goal.id, { done }));
                  });
                }}
              />
              <EditableCell
                value={goal.text}
                aria-label="Texto do objetivo ou meta"
                maxLength={500}
                className={cn("flex-1 text-sm", goal.done && "text-muted-foreground line-through")}
                onSave={(text) => updateGoalAction(projectId, goal.id, { text })}
              />
              <ConfirmDeleteButton
                label={`Excluir: ${goal.text}`}
                onConfirm={() => runWithToast(() => deleteGoalAction(projectId, goal.id))}
              />
            </li>
          ))}
        </ul>
      )}

      <NewGoalForm projectId={projectId} />
    </SheetSection>
  );
}

function NewGoalForm({ projectId }: { projectId: string }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="flex gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        const ok = await runWithToast(() => addGoalAction(projectId, text));
        setSaving(false);
        if (ok) setText("");
      }}
    >
      <Input
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label="Novo objetivo ou meta"
        placeholder="Ex.: Realizar 10 apresentações gratuitas"
        maxLength={500}
        className={FIELD_INPUT}
      />
      <Button type="submit" variant="outline" disabled={saving || !text.trim()}>
        <Plus />
        Adicionar
      </Button>
    </form>
  );
}
