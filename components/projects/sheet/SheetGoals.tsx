"use client";

import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDeleteButton } from "@/components/shared/editable";
import { cn } from "@/lib/utils";
import { addGoalsAction, deleteGoalAction, updateGoalAction } from "@/services/project-sheet-actions";
import { MAX_GOAL_LENGTH, splitGoals } from "@/lib/project-goals";
import type { GoalView } from "@/services/project-sheet-services";
import { EditableText, INLINE_FIELD, ROW_DELETE, SheetSection, runWithToast } from "./shared";

export function SheetGoals({ projectId, goals }: { projectId: string; goals: GoalView[] }) {
  // Ticking shows at once; the server's order (done ones last) arrives with the refresh
  const [optimisticGoals, setDone] = useOptimistic(goals, (current, change: { id: string; done: boolean }) =>
    current.map((goal) => (goal.id === change.id ? { ...goal, done: change.done } : goal))
  );
  const [, startTransition] = useTransition();
  const doneCount = optimisticGoals.filter((goal) => goal.done).length;

  return (
    <SheetSection
      section="objetivos"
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
        <ul className="space-y-0.5">
          {optimisticGoals.map((goal) => (
            <li key={goal.id} className="group/row flex items-start gap-2">
              <input
                type="checkbox"
                checked={goal.done}
                aria-label={goal.done ? `Reabrir: ${goal.text}` : `Concluir: ${goal.text}`}
                className="mt-2 size-4 shrink-0 accent-primary"
                onChange={(event) => {
                  const done = event.target.checked;
                  startTransition(async () => {
                    setDone({ id: goal.id, done });
                    await runWithToast(() => updateGoalAction(projectId, goal.id, { done }));
                  });
                }}
              />
              <EditableText
                value={goal.text}
                aria-label="Texto do objetivo ou meta"
                maxLength={MAX_GOAL_LENGTH}
                className={cn("flex-1 text-sm", goal.done && "text-muted-foreground line-through")}
                onSave={(text) => updateGoalAction(projectId, goal.id, { text })}
              />
              <ConfirmDeleteButton
                className={ROW_DELETE}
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
  const count = splitGoals(text).length;

  const submit = async () => {
    if (count === 0 || saving) return;
    setSaving(true);
    const result = await addGoalsAction(projectId, text).catch(() => null);
    setSaving(false);
    if (!result?.ok) {
      toast.error(result?.error ?? "Não foi possível salvar.");
      return;
    }
    setText("");
    if (result.data.count > 1) toast.success(`${result.data.count} objetivos e metas adicionados.`);
  };

  return (
    <form
      className="space-y-1"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-start gap-2">
        <Plus className="mt-2 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Enter adds, Shift+Enter breaks the line (pasting a list keeps its lines)
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          aria-label="Novos objetivos e metas, um por linha"
          placeholder="Novo objetivo ou meta (cole uma lista para adicionar vários)"
          rows={1}
          className={cn(INLINE_FIELD, "field-sizing-content max-h-60 resize-none")}
        />
        {count > 0 && (
          <Button type="submit" size="sm" disabled={saving} className="mt-0.5 shrink-0">
            {count > 1 ? `Adicionar ${count}` : "Adicionar"}
          </Button>
        )}
      </div>
      {count > 1 && (
        <p className="pl-6 text-xs text-muted-foreground">Cada linha vira um item; tracinhos e bolinhas no começo são ignorados.</p>
      )}
    </form>
  );
}
