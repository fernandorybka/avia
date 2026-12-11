"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { EditableCell } from "@/components/shared/editable";
import { TagInput } from "@/components/TagInput";
import { GroupedCadastroSelectItems } from "@/components/CadastroGroups";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { centsToInput } from "@/lib/money";
import { updateProjectDetailAction, updateProjectTagsAction, type ProjectDetailField } from "@/services/project-sheet-actions";
import type { ProjectSheetData } from "@/services/project-sheet-services";
import { FIELD_INPUT, SheetSection, runWithToast } from "./shared";

const NO_PROPONENT = "__none__";
const LAW_SUGGESTIONS = ["PNAB", "Lei Rouanet", "Lei Paulo Gustavo", "ProAC", "Edital municipal", "Edital estadual"];

function Field({ label, htmlFor, children, className }: { label: string; htmlFor: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

export function SheetDetails({ projectId, data }: { projectId: string; data: ProjectSheetData }) {
  const { details } = data;
  const id = useId();
  const save = (field: ProjectDetailField) => (value: string | null) => updateProjectDetailAction(projectId, field, value);

  return (
    <SheetSection
      section="dados"
      title="Dados"
      description="Tudo opcional: preencha o que ajudar a achar e acompanhar o projeto."
    >
      <TagInput
        initialTags={details.tags}
        allAvailableTags={data.tagSuggestions}
        onSave={(tags) => updateProjectTagsAction(projectId, tags)}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lei/edital" htmlFor={`${id}-law`}>
          <EditableCell
            id={`${id}-law`}
            value={details.lawOrCall ?? ""}
            placeholder="Ex.: PNAB, Lei Rouanet"
            list={`${id}-law-options`}
            maxLength={150}
            className={FIELD_INPUT}
            onSave={save("lawOrCall")}
          />
          <datalist id={`${id}-law-options`}>
            {LAW_SUGGESTIONS.map((option) => (
              <option key={option} value={option} />
            ))}
          </datalist>
        </Field>

        <Field label="Ano" htmlFor={`${id}-year`}>
          <EditableCell
            id={`${id}-year`}
            value={details.year === null ? "" : String(details.year)}
            placeholder="Ex.: 2026"
            inputMode="numeric"
            maxLength={4}
            className={FIELD_INPUT}
            onSave={save("year")}
          />
        </Field>

        <Field label="Identificador" htmlFor={`${id}-identifier`}>
          <EditableCell
            id={`${id}-identifier`}
            value={details.identifier ?? ""}
            placeholder="Nº do processo, PRONAC…"
            maxLength={100}
            className={FIELD_INPUT}
            onSave={save("identifier")}
          />
        </Field>

        <Field label="Valor (R$)" htmlFor={`${id}-amount`}>
          <EditableCell
            id={`${id}-amount`}
            value={details.approvedCents === null ? "" : centsToInput(details.approvedCents)}
            placeholder="0,00"
            inputMode="decimal"
            maxLength={30}
            className={FIELD_INPUT}
            onSave={save("approvedCents")}
          />
        </Field>

        <Field label="Link do edital" htmlFor={`${id}-url`}>
          <div className="flex items-center gap-1">
            <EditableCell
              id={`${id}-url`}
              value={details.callUrl ?? ""}
              placeholder="https://…"
              inputMode="url"
              maxLength={2000}
              className={FIELD_INPUT}
              onSave={save("callUrl")}
            />
            {details.callUrl && (
              <a
                href={details.callUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir o edital"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ExternalLink className="size-4" />
              </a>
            )}
          </div>
        </Field>

        <Field label="Proponente" htmlFor={`${id}-proponent`}>
          <ProponentSelect
            id={`${id}-proponent`}
            value={details.proponentGenerationId}
            data={data}
            onSave={save("proponentGenerationId")}
          />
        </Field>

        <Field label="Observações" htmlFor={`${id}-notes`} className="sm:col-span-2">
          <NotesField id={`${id}-notes`} value={details.notes ?? ""} onSave={save("notes")} />
        </Field>
      </div>
    </SheetSection>
  );
}

function ProponentSelect({
  id,
  value,
  data,
  onSave,
}: {
  id: string;
  value: string | null;
  data: ProjectSheetData;
  onSave: (value: string | null) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [saving, setSaving] = useState(false);

  if (data.people.length === 0) {
    return (
      <p id={id} className="py-1.5 text-sm text-muted-foreground">
        Nenhuma pessoa cadastrada.{" "}
        <Link href="/pessoas" className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
          Cadastrar em Pessoas
        </Link>
      </p>
    );
  }

  return (
    <Select
      value={value ?? NO_PROPONENT}
      disabled={saving}
      onValueChange={async (next) => {
        setSaving(true);
        await runWithToast(() => onSave(next === NO_PROPONENT ? null : next));
        setSaving(false);
      }}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_PROPONENT} className="text-muted-foreground">
          Nenhum
        </SelectItem>
        <SelectSeparator />
        <GroupedCadastroSelectItems items={data.people} order={data.groupOrder} />
      </SelectContent>
    </Select>
  );
}

/** Long text saved on blur; remounts when the saved value changes. */
function NotesField({ id, value, onSave }: { id: string; value: string; onSave: (value: string) => Promise<{ ok: boolean; error?: string }> }) {
  return <NotesFieldInner key={value} id={id} value={value} onSave={onSave} />;
}

function NotesFieldInner({ id, value, onSave }: { id: string; value: string; onSave: (value: string) => Promise<{ ok: boolean; error?: string }> }) {
  const [saving, setSaving] = useState(false);

  return (
    <Textarea
      id={id}
      defaultValue={value}
      disabled={saving}
      maxLength={5000}
      placeholder="Anotações livres sobre o projeto"
      className="min-h-20"
      onBlur={async (event) => {
        const textarea = event.currentTarget;
        if (textarea.value.trim() === value) return;
        setSaving(true);
        const ok = await runWithToast(() => onSave(textarea.value));
        setSaving(false);
        if (!ok) textarea.value = value;
      }}
    />
  );
}
