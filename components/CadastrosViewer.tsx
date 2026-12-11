"use client";

import { useState, useMemo, useRef, type ReactNode } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { UserCircle2, Key, Calendar, Trash2, ListOrdered, Copy, Plus, Pencil, Lock } from "lucide-react";
import { NewPersonDialog } from "./NewPersonDialog";
import type { CreatedPerson } from "@/services/document-actions";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { ConfirmDeleteButton, EditableCell } from "./shared/editable";
import {
  deleteGenerationAction,
  deleteGenerationValueAction,
  updateGenerationGroupAction,
  updateGroupOrderAction,
  renamePersonAction,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
  /** The page title, laid out next to the page actions. */
  heading: ReactNode;
}

export function CadastrosViewer({ 
  generations: initialGenerations, 
  groupedValues: initialGroupedValues,
  groupOrder: initialGroupOrder,
  heading,
}: CadastrosViewerProps) {
  const [generations, setGenerations] = useState<Generation[]>(initialGenerations);
  const [groupedValues, setGroupedValues] = useState<Record<string, Value[]>>(initialGroupedValues);
  const [groupOrder, setGroupOrder] = useState<string[]>(initialGroupOrder);
  // Start on the first cadastro as the grouped select lists them
  const [selectedId, setSelectedId] = useState<string>(
    () => groupCadastros(initialGenerations, initialGroupOrder)[0]?.items[0]?.id || ""
  );
  // Next keeps this page alive (Activity) across navigations, so fresh server data arrives as new
  // props while the state above is kept: adopt it, e.g. a person created from a document form.
  const [syncedProps, setSyncedProps] = useState({ initialGenerations, initialGroupedValues, initialGroupOrder });
  if (
    syncedProps.initialGenerations !== initialGenerations ||
    syncedProps.initialGroupedValues !== initialGroupedValues ||
    syncedProps.initialGroupOrder !== initialGroupOrder
  ) {
    setSyncedProps({ initialGenerations, initialGroupedValues, initialGroupOrder });
    setGenerations(initialGenerations);
    setGroupedValues(initialGroupedValues);
    setGroupOrder(initialGroupOrder);
    if (!initialGenerations.some(g => g.id === selectedId)) {
      setSelectedId(groupCadastros(initialGenerations, initialGroupOrder)[0]?.items[0]?.id || "");
    }
  }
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

  const newKeyRef = useRef<HTMLInputElement>(null);

  const addPerson = ({ generation, nameValue }: CreatedPerson) => {
    setGenerations(prev => [...prev, generation].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
    setGroupedValues(prev => ({ ...prev, [generation.id]: [nameValue] }));
    setSelectedId(generation.id);
    // Straight to the first field to fill; the card renders on the next frame
    requestAnimationFrame(() => newKeyRef.current?.focus());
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

  /** The person's name and their NOME field change together. */
  const rename = async (nextName: string): Promise<{ ok: boolean; error?: string }> => {
    const generationId = selectedId;
    if (!generationId) return { ok: false, error: "Nenhuma pessoa selecionada." };
    try {
      const result = await renamePersonAction(generationId, nextName);
      if (!result.ok) return result;
      const { name, nameValues } = result.data;
      setGenerations(prev => prev
        .map(g => g.id === generationId ? { ...g, name } : g)
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
      setGroupedValues(prev => {
        const others = (prev[generationId] || []).filter(v => !isNameField(v.fieldKey));
        return { ...prev, [generationId]: [...others, ...nameValues] };
      });
      toast.success("Nome alterado.");
      return { ok: true };
    } catch (error) {
      console.error(error);
      return { ok: false, error: "Erro ao renomear a pessoa." };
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

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {heading}
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {groupNames.length > 1 && (
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <ListOrdered />
                  Ordem dos agrupamentos
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Ordem dos agrupamentos</DialogTitle>
                  <DialogDescription>
                    Arraste para definir a ordem em que os agrupamentos aparecem nas listas de pessoas. Salva na hora.
                  </DialogDescription>
                </DialogHeader>
                <GroupOrderEditor groupNames={groupNames} onChange={changeGroupOrder} />
              </DialogContent>
            </Dialog>
          )}
          <NewPersonDialog
            groupNames={groupNames}
            defaultGroup={selectedGen?.groupName ?? null}
            onCreated={addPerson}
          />
        </div>
      </div>

      {generations.length === 0 ? (
        <div className="py-16 px-6 text-center bg-card rounded-xl border border-border max-w-2xl mx-auto">
          <p className="text-muted-foreground">
            Nenhuma pessoa cadastrada ainda. Crie uma em <strong>Nova pessoa</strong>, ou gere um documento: os campos marcados como &quot;Salvar&quot; viram o cadastro da pessoa aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="p-4 bg-muted/50 rounded-xl border border-border max-w-2xl mx-auto">
            <div className="space-y-2">
              <label htmlFor="profile-select" className="text-sm font-semibold text-foreground">
                Pessoa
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

          {selectedGen && (
            <Card className="border-border shadow-sm overflow-hidden flex flex-col max-w-2xl mx-auto">
              <CardHeader className="bg-muted/50 border-b border-border pb-4 flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-1 text-xl text-foreground">
                    <UserCircle2 className="w-5 h-5 shrink-0 text-primary" />
                    {/* Click the name to rename the person */}
                    <label className="group/rename flex min-w-0 flex-1 items-center gap-1">
                      <EditableCell
                        value={selectedGen.name}
                        onSave={rename}
                        aria-label="Renomear pessoa"
                        title="Clique para renomear"
                        maxLength={255}
                        className="min-w-0 flex-1 font-semibold"
                      />
                      <Pencil className="w-4 h-4 shrink-0 text-muted-foreground/60 group-hover/rename:text-foreground" aria-hidden />
                    </label>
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
                          onSave={(next) => isNameField(v.fieldKey) ? rename(next) : saveValue(v.fieldKey, next)}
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
                        {isNameField(v.fieldKey) ? (
                          // The name can't go: it is how the person is found when a document is generated
                          <span className="flex size-7 items-center justify-center text-muted-foreground/50" title="O nome não pode ser excluído, só alterado">
                            <Lock className="w-3.5 h-3.5" aria-label="O nome não pode ser excluído, só alterado" />
                          </span>
                        ) : (
                          <ConfirmDeleteButton label="Excluir campo" onConfirm={() => removeValue(v.fieldKey)} />
                        )}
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
                    const result = isNameField(newKey.trim()) ? await rename(newValue) : await saveValue(newKey, newValue);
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
                    ref={newKeyRef}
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
        </div>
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

function isNameField(fieldKey: string): boolean {
  return fieldKey.toUpperCase() === "NOME";
}
