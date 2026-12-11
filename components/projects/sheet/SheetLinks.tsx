"use client";

import { useId, useState } from "react";
import { ExternalLink, Link2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDeleteButton, EditableCell } from "@/components/shared/editable";
import { addProjectLinkAction, deleteProjectLinkAction, updateProjectLinkAction } from "@/services/project-sheet-actions";
import type { ProjectLinkView } from "@/services/project-sheet-services";
import { FIELD_INPUT, SheetSection, runWithToast } from "./shared";

export function SheetLinks({ projectId, links }: { projectId: string; links: ProjectLinkView[] }) {
  return (
    <SheetSection
      section="links"
      title={
        <>
          Links
          {links.length > 0 && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {links.length} {links.length === 1 ? "link" : "links"}
            </span>
          )}
        </>
      }
      description="Pasta no drive, formulário de inscrição, release, o que quiser ter à mão."
    >
      {links.length > 0 && (
        <ul className="divide-y">
          {links.map((link) => (
            <li key={link.id} className="flex items-center gap-2 py-2">
              <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <EditableCell
                  value={link.label}
                  aria-label={`Nome do link ${link.label}`}
                  maxLength={150}
                  className="w-full text-sm"
                  onSave={(label) => updateProjectLinkAction(projectId, link.id, { label })}
                />
                <EditableCell
                  value={link.url}
                  aria-label={`Endereço do link ${link.label}`}
                  maxLength={2000}
                  className="w-full truncate text-xs text-muted-foreground"
                  onSave={(url) => updateProjectLinkAction(projectId, link.id, { url })}
                />
              </div>
              <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-foreground">
                <a href={link.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${link.label}`}>
                  <ExternalLink />
                </a>
              </Button>
              <ConfirmDeleteButton
                label={`Excluir o link ${link.label}`}
                onConfirm={() => runWithToast(() => deleteProjectLinkAction(projectId, link.id))}
              />
            </li>
          ))}
        </ul>
      )}

      <NewLinkForm projectId={projectId} />
    </SheetSection>
  );
}

function NewLinkForm({ projectId }: { projectId: string }) {
  const id = useId();
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        const ok = await runWithToast(() => addProjectLinkAction(projectId, label, url));
        setSaving(false);
        if (ok) {
          setLabel("");
          setUrl("");
        }
      }}
    >
      <div className="min-w-36 flex-1">
        <label htmlFor={`${id}-url`} className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Endereço
        </label>
        <Input
          id={`${id}-url`}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://…"
          inputMode="url"
          maxLength={2000}
          className={FIELD_INPUT}
        />
      </div>
      <div className="min-w-36 flex-1">
        <label htmlFor={`${id}-label`} className="mb-1.5 block text-xs font-medium text-muted-foreground">
          Nome (opcional)
        </label>
        <Input
          id={`${id}-label`}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Ex.: Pasta de fotos"
          maxLength={150}
          className={FIELD_INPUT}
        />
      </div>
      <Button type="submit" variant="outline" disabled={saving || !url.trim()}>
        <Plus />
        Adicionar
      </Button>
    </form>
  );
}
