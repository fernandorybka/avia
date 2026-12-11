"use client";

import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Download, FileText, Paperclip, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDeleteButton, EditableCell } from "@/components/shared/editable";
import { fileTooLargeMessage, formatFileSize, MAX_PROJECT_FILE_BYTES } from "@/lib/project-files";
import { deleteProjectFileAction, renameProjectFileAction, uploadProjectFileAction } from "@/services/project-sheet-actions";
import type { ProjectFileView } from "@/services/project-sheet-services";
import { FIELD_INPUT, SheetSection, runWithToast } from "./shared";

export function SheetFiles({ projectId, files }: { projectId: string; files: ProjectFileView[] }) {
  return (
    <SheetSection title="Arquivos" description="Qualquer arquivo de até 2 MB: termo assinado, edital, comprovantes…">
      {files.length > 0 && (
        <ul className="divide-y">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-2 py-2">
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

  const reset = () => {
    setFile(null);
    setName("");
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <form
      className="flex flex-wrap items-end gap-2"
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
        onChange={(event) => {
          const chosen = event.target.files?.[0] ?? null;
          if (chosen && chosen.size > MAX_PROJECT_FILE_BYTES) {
            toast.error(fileTooLargeMessage(chosen.size));
            reset();
            return;
          }
          setFile(chosen);
          // Suggest the file's own name; anything typed first is kept
          if (chosen && !name.trim()) setName(nameFromFilename(chosen.name));
        }}
      />
      <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
        <Paperclip />
        {file ? "Trocar arquivo" : "Escolher arquivo"}
      </Button>

      {file && (
        <>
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
              className={FIELD_INPUT}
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
      )}
    </form>
  );
}
