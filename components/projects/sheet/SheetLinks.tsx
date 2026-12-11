"use client";

import { useState } from "react";
import { ExternalLink, Link2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDeleteButton, EditableCell } from "@/components/shared/editable";
import { addProjectLinkAction, deleteProjectLinkAction, updateProjectLinkAction } from "@/services/project-sheet-actions";
import type { ProjectLinkView } from "@/services/project-sheet-services";
import { cn } from "@/lib/utils";
import { INLINE_FIELD, ROW_DELETE, SheetSection, runWithToast } from "./shared";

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
        <ul className="space-y-1">
          {links.map((link) => (
            <li key={link.id} className="group/row flex items-center gap-2">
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
                className={ROW_DELETE}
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
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="flex flex-wrap items-center gap-x-2 gap-y-1"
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
      <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <Input
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        aria-label="Endereço do novo link"
        placeholder="Cole um link"
        inputMode="url"
        maxLength={2000}
        className={cn(INLINE_FIELD, "min-w-40 flex-1")}
      />
      {url.trim() && (
        <>
          <Input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            aria-label="Nome do novo link (opcional)"
            placeholder="Nome (opcional)"
            maxLength={150}
            className={cn(INLINE_FIELD, "min-w-36 flex-1")}
          />
          <Button type="submit" size="sm" disabled={saving}>
            Adicionar
          </Button>
        </>
      )}
    </form>
  );
}
