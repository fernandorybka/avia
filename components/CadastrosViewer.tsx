"use client";

import { useState, useMemo } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { UserCircle2, Key, Calendar, Trash2, ListOrdered, Copy, Plus } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ConfirmDeleteButton, EditableCell } from "./shared/editable";
import {
  deleteGenerationAction,
  deleteGenerationValueAction,
  updateGenerationGroupAction,
  updateGroupOrderAction,
  upsertGenerationValueAction,
} from "@/services/document-actions";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GroupedCadastroSelectItems, GroupOrderEditor, GroupPicker } from "./CadastroGroups";
import { groupCadastros, listGroupNames } from "@/lib/cadastro-groups";

type Generation = {
  id: string;
  name: string;
  groupName: string | null;
  createdAt: Date;
};

type Value = {
  id: string;
  generationId: string;
  fieldKey: string;
  fieldValue: string;
};

interface CadastrosViewerProps {
  generations: Generation[];
  groupedValues: Record<string, Value[]>;
  groupOrder: string[];
}

export function CadastrosViewer({ 
  generations: initialGenerations, 
  groupedValues: initialGroupedValues,
  groupOrder: initialGroupOrder
}: CadastrosViewerProps) {
  const [generations, setGenerations] = useState<Generation[]>(initialGenerations);
  const [groupedValues, setGroupedValues] = useState<Record<string, Value[]>>(initialGroupedValues);
  const [groupOrder, setGroupOrder] = useState<string[]>(initialGroupOrder);
  // Start on the first cadastro as the grouped select lists them
  const [selectedId, setSelectedId] = useState<string>(
    () => groupCadastros(initialGenerations, initialGroupOrder)[0]?.items[0]?.id || ""
  );
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSavingGroup, setIsSavingGroup] = useState(false);
  const groupNames = useMemo(() => listGroupNames(generations, groupOrder), [generations, groupOrder]);

  const changeGroupOrder = async (nextOrder: string[]) => {
    const previous = groupOrder;
    setGroupOrder(nextOrder);
    const result = await updateGroupOrderAction(nextOrder).catch(() => null);
    if (!result?.ok) {
      setGroupOrder(previous);
      toast.error(result?.error ?? "Erro ao salvar a ordem dos agrupamentos.");
    }
  };

  const changeGroup = async (groupName: string | null) => {
    if (!selectedId) return;

    setIsSavingGroup(true);
    try {
      const result = await updateGenerationGroupAction(selectedId, groupName);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setGenerations(prev => prev.map(g => g.id === selectedId ? { ...g, groupName: result.data.groupName } : g));
      toast.success("Agrupamento atualizado.");
    } catch (error) {
      toast.error("Erro ao alterar o agrupamento.");
      console.error(error);
    } finally {
      setIsSavingGroup(false);
    }
  };
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const confirmDelete = async () => {
    if (!selectedId) return;

    setIsDeleting(true);
    try {
      const result = await deleteGenerationAction(selectedId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Cadastro da pessoa excluído.");
      
      const newGenerations = generations.filter(g => g.id !== selectedId);
      setGenerations(newGenerations);
      
      // Update groupedValues by removing the deleted generation
      const newGroupedValues = { ...groupedValues };
      delete newGroupedValues[selectedId];
      setGroupedValues(newGroupedValues);

      setSelectedId(groupCadastros(newGenerations, groupOrder)[0]?.items[0]?.id || "");
      setShowDeleteDialog(false);
    } catch (error) {
      toast.error("Erro ao excluir o cadastro da pessoa.");
      console.error(error);
    } finally {
      setIsDeleting(false);
    }
  };


  const copyValue = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copiado!", { duration: 1500 });
    } catch (error) {
      toast.error("Não foi possível copiar.");
      console.error(error);
    }
  };

  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [isAdding, setIsAdding] = useState(false);

  /** Creates or updates a field of the selected cadastro; existing fields are overwritten. */
  const saveValue = async (fieldKey: string, fieldValue: string): Promise<{ ok: boolean; error?: string }> => {
    const generationId = selectedId;
    if (!generationId) return { ok: false, error: "Nenhuma pessoa selecionada." };
    try {
      const result = await upsertGenerationValueAction(generationId, fieldKey, fieldValue);
      if (!result.ok) return result;
      const saved = result.data;
      setGroupedValues(prev => {
        const current = prev[generationId] || [];
        const exists = current.some(v => v.fieldKey === saved.fieldKey);
        return {
          ...prev,
          [generationId]: exists
            ? current.map(v => v.fieldKey === saved.fieldKey ? saved : v)
            : [...current, saved],
        };
      });
      return { ok: true };
    } catch (error) {
      console.error(error);
      return { ok: false, error: "Erro ao salvar o campo." };
    }
  };

  const removeValue = async (fieldKey: string) => {
    const generationId = selectedId;
    try {
      const result = await deleteGenerationValueAction(generationId, fieldKey);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setGroupedValues(prev => ({
        ...prev,
        [generationId]: (prev[generationId] || []).filter(v => v.fieldKey !== fieldKey),
      }));
      toast.success("Campo excluído.");
    } catch (error) {
      toast.error("Erro ao excluir o campo.");
      console.error(error);
    }
  };

  const selectedGen = generations.find(g => g.id === selectedId);
  
  const genValues = useMemo(() => {
    if (!selectedId) return [];
    const rawValues = groupedValues[selectedId] || [];
    return [...rawValues].sort((a, b) => {
      const isANome = a.fieldKey.toUpperCase() === "NOME";
      const isBNome = b.fieldKey.toUpperCase() === "NOME";
      if (isANome) return -1;
      if (isBNome) return 1;
      return a.fieldKey.localeCompare(b.fieldKey);
    });
  }, [selectedId, groupedValues]);

  if (generations.length === 0) {
    return (
      <div className="col-span-full py-16 text-center bg-card rounded-xl border border-border max-w-2xl mx-auto">
        <p className="text-muted-foreground">Nenhuma pessoa cadastrada ainda. Ao gerar um documento, os campos marcados como &quot;Salvar&quot; viram o cadastro da pessoa aqui.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="p-4 bg-muted/50 rounded-xl border border-border max-w-md mx-auto">
        <div className="space-y-2">
          <label htmlFor="profile-select" className="text-sm font-semibold text-foreground">
            Selecione a pessoa
          </label>
          <Select value={selectedId} onValueChange={setSelectedId}>
            <SelectTrigger id="profile-select" className="w-full bg-background">
              <SelectValue placeholder="Selecione uma pessoa" />
            </SelectTrigger>
            <SelectContent>
              <GroupedCadastroSelectItems items={generations} order={groupOrder} />
            </SelectContent>
          </Select>
        </div>
      </div>

      {groupNames.length > 1 && (
        <details className="p-4 bg-muted/50 rounded-xl border border-border max-w-md mx-auto">
          <summary className="text-sm font-semibold text-foreground cursor-pointer flex items-center gap-2">
            <ListOrdered className="w-4 h-4" />
            Ordem dos agrupamentos
          </summary>
          <p className="text-xs text-muted-foreground mt-2 mb-3">
            Define a ordem em que os agrupamentos aparecem nas listas de pessoas.
          </p>
          <GroupOrderEditor groupNames={groupNames} onChange={changeGroupOrder} />
        </details>
      )}

      {selectedGen && (
        <Card className="border-border shadow-sm overflow-hidden flex flex-col max-w-2xl mx-auto">
          <CardHeader className="bg-muted/50 border-b border-border pb-4 flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl text-foreground">
                <UserCircle2 className="w-5 h-5 text-primary" />
                {selectedGen.name}
              </CardTitle>
              <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-2">
                <Calendar className="w-3.5 h-3.5" />
                Salvo originalmente em: {new Date(selectedGen.createdAt).toLocaleString("pt-BR")}
              </p>
            </div>
            <Button 
                variant="ghost" 
                size="icon" 
                className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                onClick={() => setShowDeleteDialog(true)}
                disabled={isDeleting}
                title="Excluir o cadastro desta pessoa"
              >
                <Trash2 className="w-5 h-5" />
              </Button>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="space-y-2 mb-4 pb-4 border-b border-border/50">
              <label htmlFor="group-picker" className="text-sm font-semibold text-foreground">
                Agrupamento
              </label>
              <GroupPicker
                id="group-picker"
                value={selectedGen.groupName}
                onChange={changeGroup}
                groupNames={groupNames}
                disabled={isSavingGroup}
              />
            </div>
            {genValues.length === 0 ? (
              <p className="text-sm text-muted-foreground italic text-center py-6">Nenhum campo salvo para esta pessoa.</p>
            ) : (
              <div className="space-y-2">
                {genValues.map(v => (
                  <div key={v.id} className="flex items-center gap-2 text-sm border-b border-border/50 pb-2 last:border-0 last:pb-0">
                    <div className="flex items-center gap-1.5 text-muted-foreground font-medium w-2/5 shrink-0 break-all">
                      <Key className="w-4 h-4 shrink-0 text-muted-foreground/60" />
                      {v.fieldKey.replace(/_/g, " ")}
                    </div>
                    <EditableCell
                      value={v.fieldValue}
                      onSave={(next) => saveValue(v.fieldKey, next)}
                      aria-label={`Valor de ${v.fieldKey.replace(/_/g, " ")}`}
                      className="flex-1 font-mono text-sm bg-muted text-right"
                    />
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => copyValue(v.fieldValue)}
                      aria-label="Copiar valor"
                      title="Copiar valor"
                      className="text-muted-foreground"
                    >
                      <Copy />
                    </Button>
                    <ConfirmDeleteButton label="Excluir campo" onConfirm={() => removeValue(v.fieldKey)} />
                  </div>
                ))}
              </div>
            )}
            <form
              className="flex flex-col sm:flex-row gap-2 mt-4 pt-4 border-t border-border/50"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!newKey.trim() || !newValue.trim()) return;
                setIsAdding(true);
                const result = await saveValue(newKey, newValue);
                setIsAdding(false);
                if (result.ok) {
                  setNewKey("");
                  setNewValue("");
                  toast.success("Campo salvo.");
                } else {
                  toast.error(result.error);
                }
              }}
            >
              <Input
                value={newKey}
                onChange={(event) => setNewKey(event.target.value)}
                placeholder="Campo (ex.: CPF)"
                aria-label="Nome do novo campo"
                maxLength={255}
                className="sm:w-2/5"
              />
              <Input
                value={newValue}
                onChange={(event) => setNewValue(event.target.value)}
                placeholder="Valor"
                aria-label="Valor do novo campo"
                className="flex-1"
              />
              <Button type="submit" variant="secondary" disabled={isAdding || !newKey.trim() || !newValue.trim()}>
                <Plus />
                Adicionar
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Você tem certeza absoluta?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. Isso excluirá permanentemente o cadastro da pessoa
              <strong> {selectedGen?.name}</strong> e todos os seus dados salvos do nosso banco de dados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              variant="destructive"
              disabled={isDeleting}
            >
              {isDeleting ? "Excluindo..." : "Sim, excluir permanentemente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
