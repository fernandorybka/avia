"use client";

import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FileText, FileUp, Paperclip, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDeleteButton, EditableCell } from "@/components/shared/editable";
import { cn } from "@/lib/utils";
import { fileTooLargeMessage, formatFileSize, MAX_PROJECT_FILE_BYTES } from "@/lib/project-files";
import { deleteProjectFileAction, renameProjectFileAction, uploadProjectFileAction } from "@/services/project-sheet-actions";
import type { ProjectFileView } from "@/services/project-sheet-services";
import { INLINE_FIELD, ROW_DELETE, SheetSection, runWithToast } from "./shared";

export function SheetFiles({ projectId, files }: { projectId: string; files: ProjectFileView[] }) {
  return (
    <SheetSection
      section="arquivos"
      title={
        <>
          Arquivos
          {files.length > 0 && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {files.length} {files.length === 1 ? "arquivo" : "arquivos"}
            </span>
          )}
        </>
      }
      description="Qualquer arquivo de até 2 MB: termo assinado, edital, comprovantes…"
    >
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((file) => (
            <li key={file.id} className="group/row flex items-center gap-2">
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <EditableCell
                value={file.name}
                aria-label={`Nome do arquivo ${file.name}`}
                maxLength={150}
                className="min-w-0 flex-1 text-sm"
                onSave={(name) => renameProjectFileAction(projectId, file.id, name)}
              />
              <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                {formatFileSize(file.sizeBytes)} · {new Date(file.createdAt).toLocaleDateString("pt-BR")}
              </span>
              <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-foreground">
                <a href={`/api/projetos/${projectId}/arquivos/${file.id}`} download aria-label={`Baixar ${file.name}`}>
                  <Download />
                </a>
              </Button>
              <ConfirmDeleteButton
                className={ROW_DELETE}
                label={`Excluir o arquivo ${file.name}`}
                onConfirm={() => runWithToast(() => deleteProjectFileAction(projectId, file.id))}
              />
            </li>
          ))}
        </ul>
      )}

      <UploadForm projectId={projectId} />
    </SheetSection>
  );
}

function nameFromFilename(filename: string): string {
  return filename.replace(/\.[a-z0-9]{1,10}$/i, "");
}

function UploadForm({ projectId }: { projectId: string }) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);

  const reset = () => {
    setFile(null);
    setName("");
    if (fileInput.current) fileInput.current.value = "";
  };

  /** From the picker or a drop: too large is refused at once, before anything is sent. */
  const pick = (chosen: File | null) => {
    if (!chosen) return;
    if (chosen.size > MAX_PROJECT_FILE_BYTES) {
      toast.error(fileTooLargeMessage(chosen.size));
      reset();
      return;
    }
    setFile(chosen);
    // Suggest the file's own name; anything typed first is kept
    if (!name.trim()) setName(nameFromFilename(chosen.name));
  };

  return (
    <form
      onDragOver={(event) => {
        if (saving || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        // Moving over a child fires dragleave on the form too: only leaving the form counts
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!saving) pick(event.dataTransfer.files?.[0] ?? null);
      }}
      className={cn(
        "flex flex-wrap items-end gap-2 rounded-xl border-2 border-dashed p-3 transition-colors",
        dragging ? "border-primary bg-primary/5" : "border-border"
      )}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!file) return;
        const formData = new FormData();
        formData.set("file", file);
        formData.set("name", name);
        setSaving(true);
        const ok = await runWithToast(() => uploadProjectFileAction(projectId, formData), "Não foi possível enviar o arquivo.");
        setSaving(false);
        if (ok) {
          toast.success("Arquivo anexado.");
          reset();
        }
      }}
    >
      <input
        ref={fileInput}
        id={`${id}-file`}
        type="file"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => pick(event.target.files?.[0] ?? null)}
      />

      {file ? (
        <>
          <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} disabled={saving}>
            <Paperclip />
            Trocar arquivo
          </Button>
          <div className="min-w-48 flex-1">
            <label htmlFor={`${id}-name`} className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Nome · {formatFileSize(file.size)}
            </label>
            <Input
              id={`${id}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nome do arquivo"
              maxLength={150}
              autoFocus
              className={INLINE_FIELD}
            />
          </div>
          <Button type="submit" disabled={saving || !name.trim()}>
            <Upload />
            {saving ? "Enviando…" : "Anexar"}
          </Button>
          <Button type="button" variant="ghost" onClick={reset} disabled={saving}>
            Cancelar
          </Button>
        </>
      ) : (
        <div className="flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 py-2 text-sm text-muted-foreground">
          <FileUp className="size-5" aria-hidden />
          <span>{dragging ? "Solte para anexar" : "Arraste um arquivo aqui ou"}</span>
          {!dragging && (
            <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
              <Paperclip />
              Escolher arquivo
            </Button>
          )}
        </div>
      )}
    </form>
  );
}
