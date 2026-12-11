"use client";

import { useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { GroupPicker } from "./CadastroGroups";
import { createPersonAction, type CreatedPerson } from "@/services/document-actions";

interface NewPersonDialogProps {
  groupNames: string[];
  /** Starts the picker on this group, e.g. the one of the person on screen. */
  defaultGroup?: string | null;
  onCreated: (person: CreatedPerson) => void;
}

export function NewPersonDialog({ groupNames, defaultGroup = null, onCreated }: NewPersonDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [groupName, setGroupName] = useState<string | null>(defaultGroup);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next) {
      setName("");
      setGroupName(defaultGroup);
      setError(null);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setIsSaving(true);
    setError(null);
    const result = await createPersonAction(name, groupName).catch(() => null);
    setIsSaving(false);
    if (!result?.ok) {
      setError(result?.error ?? "Erro ao criar a pessoa.");
      return;
    }
    setOpen(false);
    toast.success(`Pessoa criada: ${result.data.generation.name}`, {
      description: "Agora preencha os outros dados, como CPF e endereço.",
    });
    onCreated(result.data);
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus />
          Nova pessoa
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Nova pessoa</DialogTitle>
            <DialogDescription>
              Comece pelo nome. Os outros dados (CPF, endereço…) você preenche em seguida.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="new-person-name">Nome</Label>
            <Input
              id="new-person-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              placeholder="Nome completo ou razão social"
              autoComplete="off"
              maxLength={255}
              autoFocus
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "new-person-error" : undefined}
            />
            {error && (
              <p id="new-person-error" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-person-group">Agrupamento</Label>
            <GroupPicker id="new-person-group" value={groupName} onChange={setGroupName} groupNames={groupNames} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isSaving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving || !name.trim()}>
              {isSaving && <Loader2 className="animate-spin" />}
              Criar pessoa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
