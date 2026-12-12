"use client";

import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "./ui/card";
import { createGenerationAction, fetchGenerationValuesAction, fetchProjectFillAction } from "@/services/document-actions";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Loader2, CheckCircle2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Switch } from "./ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GroupedCadastroSelectItems, GroupPicker } from "./CadastroGroups";
import { SuggestInput } from "./shared/SuggestInput";
import { listGroupNames } from "@/lib/cadastro-groups";
import { staleFieldUpdates } from "@/lib/person-values";
import {
  applyMask,
  completeOnBlur,
  derivedFields,
  derivedValue,
  fieldKind,
  fieldWarning,
  formatLoaded,
  projectFieldValues,
  hasRubricaFields,
  isRubricaCodeField,
  isRubricaField,
  rubricaFieldValues,
  savedByDefault,
  type ProjectFill,
  hasMask,
  inputProps,
  missingFields,
  nextMissing,
  withFieldDefaults,
  type FieldKind,
} from "@/lib/field-kinds";

interface Placeholder {
  fieldKey: string;
}

interface TemplateFormProps {
  templateId: string;
  templateName: string;
  placeholders: Placeholder[];
  pastGenerations?: { id: string; name: string; groupName: string | null }[];
  groupOrder?: string[];
  /** Rendered next to the title, e.g. the favorite star. */
  titleAction?: React.ReactNode;
  /** The project whose Documentos tab led here: fills PROJETO_* and PROPONENTE_* fields. None from elsewhere. */
  project?: { id: string; name: string } | null;
}

export function TemplateForm({ templateId, templateName, placeholders: initialPlaceholders, pastGenerations = [], groupOrder = [], titleAction, project = null }: TemplateFormProps) {
  const router = useRouter();
  const placeholders = useMemo(() => {
    return [...initialPlaceholders].sort((a, b) => {
      const isANome = a.fieldKey.toUpperCase() === "NOME";
      const isBNome = b.fieldKey.toUpperCase() === "NOME";
      if (isANome) return -1;
      if (isBNome) return 1;
      return 0;
    });
  }, [initialPlaceholders]);
  const fieldKeys = useMemo(() => placeholders.map(p => p.fieldKey), [placeholders]);
  // Fields written from another (an amount written out), and which field each follows
  const derived = useMemo(() => derivedFields(fieldKeys), [fieldKeys]);
  const kinds = useMemo(
    () => Object.fromEntries(fieldKeys.map(key => [key, fieldKind(key)])) as Record<string, FieldKind>,
    [fieldKeys],
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<string>("new");
  const [nameChange, setNameChange] = useState<"rename" | "new">("rename");
  const [groupName, setGroupName] = useState<string | null>(null);
  const groupNames = useMemo(() => listGroupNames(pastGenerations, groupOrder), [pastGenerations, groupOrder]);
  const [shouldSaveMap, setShouldSaveMap] = useState<Record<string, boolean>>(() => {
    // Dates, amounts and the project's data belong to this document, not to the person
    return Object.fromEntries(fieldKeys.map(key => [key, savedByDefault(key)]));
  });

  const schemaShape: Record<string, z.ZodString> = {};
  placeholders.forEach((p) => {
    schemaShape[p.fieldKey] = z.string().min(1, "Campo obrigatório");
  });

  const schema = z.object(schemaShape);
  type FormData = z.infer<typeof schema>;

  const { register, handleSubmit, reset, setValue, getValues, setFocus, control, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: withFieldDefaults(fieldKeys, {}, new Date()),
  });
  const watchedValues = useWatch({ control }) as Record<string, string | undefined>;

  // Picking a cadastro brings its level along; a blank form starts without one
  // (adjusted during render, not in an effect)
  const [syncedProfile, setSyncedProfile] = useState({ selectedProfile, pastGenerations });
  if (syncedProfile.selectedProfile !== selectedProfile || syncedProfile.pastGenerations !== pastGenerations) {
    setSyncedProfile({ selectedProfile, pastGenerations });
    setGroupName(pastGenerations.find(g => g.id === selectedProfile)?.groupName ?? null);
    setNameChange("rename");
  }

  // A picked person whose name is edited here: ask whether to rename them or create someone new
  const nameKey = placeholders.find(p => p.fieldKey.toUpperCase() === "NOME")?.fieldKey;
  const selectedPerson = pastGenerations.find(g => g.id === selectedProfile);
  const watchedName = useWatch({ control, name: nameKey ?? "" }) as string | undefined;
  const typedName = nameKey ? watchedName?.trim() ?? "" : "";
  // Which person's values the fields hold: until a picked person's values arrive, the fields still
  // show the previous ones, and comparing those names would flash the rename notice
  const [loadedProfile, setLoadedProfile] = useState(selectedProfile);
  // Set when a person is picked in the list, so their first missing field gets the focus once loaded
  const focusFirstMissing = useRef(false);
  // People already loaded on this page: picking one again shows them at once, then checks the database
  const savedValuesCache = useRef(new Map<string, Record<string, string>>());
  // Fields typed in since the current person was shown: a background update never overwrites them
  const editedKeys = useRef(new Set<string>());
  const [projectFill, setProjectFill] = useState<ProjectFill | null>(null);
  const [rubricaId, setRubricaId] = useState("none");
  const rubrica = projectFill?.rubricas.find(r => r.id === rubricaId) ?? null;
  const offerRubricas = Boolean(projectFill?.rubricas.length) && hasRubricaFields(fieldKeys);
  const rubricaSuggestions = (projectFill?.rubricas ?? []).map((r) => ({
    value: r.id,
    label: r.code ? `${r.code} · ${r.name}` : r.name,
    current: r.id === rubricaId,
  }));
  // The picked project's values for this model's fields; they win over what the person has saved
  const projectValues = useRef<Record<string, string>>({});
  /** A person's saved values with the project's on top. */
  const withProject = (saved: Record<string, string>) => ({ ...saved, ...projectValues.current });
  // Only once the picked person's values are in: before that the fields hold the previous ones
  const showMissing = selectedProfile !== "new" && loadedProfile === selectedProfile;
  const missing = missingFields(fieldKeys, watchedValues);

  const nameChanged = Boolean(
    selectedPerson && loadedProfile === selectedProfile && typedName && typedName !== selectedPerson.name
  );

  useEffect(() => {
    let active = true;
    async function loadValues() {
      if (selectedProfile === "new") {
        reset(withFieldDefaults(fieldKeys, withProject({}), new Date()));
        setLoadedProfile("new");
      } else {
        const generation = pastGenerations.find(g => g.id === selectedProfile);
        if (!generation || !active) return;

        const showPerson = (saved: Record<string, string>) => {
          const loaded = withFieldDefaults(fieldKeys, withProject(saved), new Date());
          reset(loaded);
          editedKeys.current.clear();
          setLoadedProfile(generation.id);
          // Picked from the list: start where something is missing
          if (focusFirstMissing.current) {
            focusFirstMissing.current = false;
            const first = nextMissing(fieldKeys, loaded);
            // Next frame: right after reset() the fields aren't focusable through setFocus yet
            requestAnimationFrame(() => {
              if (first) setFocus(first);
              else document.getElementById("profile-select")?.focus();
            });
          }
        };

        // Seen before on this page: show it now, and check the database below
        const cached = savedValuesCache.current.get(generation.id);
        if (cached) showPerson(cached);

        const result = await fetchGenerationValuesAction(generation.id);
        if (!active) return;
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        const fresh = Object.fromEntries(result.data.map(v => [v.fieldKey, v.fieldValue]));
        savedValuesCache.current.set(generation.id, fresh);
        if (!cached) {
          showPerson(fresh);
          return;
        }
        // Changed elsewhere meanwhile (e.g. in Pessoas): bring up to date what wasn't typed over here
        const today = new Date();
        const updates = staleFieldUpdates(
          fieldKeys,
          withFieldDefaults(fieldKeys, withProject(cached), today),
          withFieldDefaults(fieldKeys, withProject(fresh), today),
          editedKeys.current,
        );
        for (const [key, value] of Object.entries(updates)) setValue(key, value);
        // A derived field follows what its source shows now, which may be what was typed here
        for (const d of derived) {
          if (editedKeys.current.has(d.key)) continue;
          const text = derivedValue(d.key, getValues(d.from) ?? "");
          if (text !== null) setValue(d.key, text);
        }
      }
    }
    loadValues();
    return () => { active = false; };
  }, [selectedProfile, pastGenerations, fieldKeys, derived, reset, setFocus, setValue, getValues]);

  /**
   * Rewrites the fields that follow `fieldKey` (its amount written out) from its new value.
   * One written over by hand is left alone until it's emptied; a value that isn't an amount
   * ("a combinar") leaves it as it is.
   */
  const followDerived = useCallback((fieldKey: string, value: string) => {
    for (const d of derived) {
      if (d.from !== fieldKey) continue;
      if (editedKeys.current.has(d.key) && getValues(d.key)?.trim()) continue;
      const text = value.trim() ? derivedValue(d.key, value) : "";
      if (text === null) continue;
      setValue(d.key, text);
      // Written by us now, not by hand: it keeps following
      editedKeys.current.delete(d.key);
    }
  }, [derived, getValues, setValue]);

  /** A rubrica picked in its field: fills its code and name, even over what was typed. */
  const pickRubrica = (id: string) => {
    const picked = projectFill?.rubricas.find(r => r.id === id) ?? null;
    for (const [key, value] of Object.entries(rubricaFieldValues(fieldKeys, picked))) {
      editedKeys.current.delete(key);
      setValue(key, value, { shouldValidate: Boolean(errors[key]) });
    }
    // Kept for the document: it stays when another person is loaded
    setRubricaId(id);
  };

  // The project this page was opened from: its data, fetched once
  const projectId = project?.id ?? null;
  useEffect(() => {
    if (!projectId) return;
    let active = true;
    fetchProjectFillAction(projectId).then((result) => {
      if (!active) return;
      if (result.ok) setProjectFill(result.data);
      else toast.error(result.error);
    });
    return () => { active = false; };
  }, [projectId]);

  // The project's data and the picked rubrica fill their fields. A rubrica is unpicked only by
  // typing over it, so what it wrote stays; the project's own fields are cleared when it changes
  useEffect(() => {
    const values = projectFill
      ? { ...projectFieldValues(fieldKeys, projectFill), ...rubricaFieldValues(fieldKeys, rubrica) }
      : {};
    const previous = projectValues.current;
    projectValues.current = values;
    // Never over what was typed here: editedKeys is cleared whenever a person is shown
    for (const key of Object.keys(previous)) {
      if (!(key in values) && !editedKeys.current.has(key) && !isRubricaField(key)) setValue(key, "");
    }
    const written: [string, string][] = [];
    for (const [key, value] of Object.entries(values)) {
      if (editedKeys.current.has(key)) continue;
      const formatted = formatLoaded(fieldKind(key), value);
      setValue(key, formatted);
      written.push([key, formatted]);
    }
    // After every field is set, so a derived field isn't cleared by a later one
    for (const [key, value] of written) followDerived(key, value);
  }, [projectFill, rubrica, fieldKeys, setValue, followDerived]);

  const toggleSave = (fieldKey: string, value?: boolean) => {
    setShouldSaveMap(prev => ({
      ...prev,
      [fieldKey]: value !== undefined ? value : !prev[fieldKey]
    }));
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const getFilenameFromHeader = (headerValue: string | null): string => {
    if (!headerValue) {
      return `${templateName}.docx`;
    }

    const utf8Match = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
      return decodeURIComponent(utf8Match[1]);
    }

    const fallbackMatch = headerValue.match(/filename="?([^";]+)"?/i);
    if (fallbackMatch?.[1]) {
      return fallbackMatch[1];
    }

    return `${templateName}.docx`;
  };

  const onSubmit = async (data: FormData) => {
    const genName = data["NOME"] || data["nome"] || data["Nome"];
    if (!genName || typeof genName !== 'string' || !genName.trim()) {
      alert("É necessário que exista e esteja preenchido um campo chamado 'NOME' no formulário para salvar o cadastro da pessoa.");
      return;
    }
    
    setIsSubmitting(true);
    try {
      const renameId = nameChanged && nameChange === "rename" ? selectedPerson?.id ?? null : null;
      const response = await createGenerationAction(templateId, genName.trim(), data, shouldSaveMap, groupName, renameId);
      if (!response.ok) {
        toast.error(response.error);
        return;
      }
      const { generationId } = response.data;

      const downloadResponse = await fetch("/api/download", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          templateId,
          generationId,
          values: data,
        }),
      });

      if (!downloadResponse.ok) {
        throw new Error("Falha ao baixar documento");
      }

      const filename = getFilenameFromHeader(downloadResponse.headers.get("Content-Disposition"));
      const blob = await downloadResponse.blob();
      triggerDownload(blob, filename);
      
      toast.success("Documento gerado com sucesso!", {
        description: "O download deve começar em instantes.",
      });
      
      // Sync form with actually saved values to clear non-saved inputs
      const saved = await fetchGenerationValuesAction(generationId);
      const savedValues = Object.fromEntries((saved.ok ? saved.data : []).map(v => [v.fieldKey, v.fieldValue]));
      if (saved.ok) savedValuesCache.current.set(generationId, savedValues);
      // Fields not saved go blank, except dates, which come back as today
      reset(withFieldDefaults(fieldKeys, withProject(savedValues), new Date()));
      setSelectedProfile(generationId);
      
      router.refresh();
      
    } catch (error) {
      console.error("Failed to create generation:", error);
      toast.error("Houve um erro ao processar seu documento.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative">
      {isSubmitting && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-card p-8 rounded-2xl shadow-2xl border border-border flex flex-col items-center gap-4 text-center max-w-xs mx-4">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-xl text-foreground">Gerando...</h3>
              <p className="text-sm text-muted-foreground">Isso deve levar apenas alguns instantes.</p>
            </div>
          </div>
        </div>
      )}

      <Card className="w-full max-w-2xl mx-auto shadow-lg border-border">
        <CardHeader className="border-b bg-muted/50 rounded-t-xl">
          <div className="flex items-start justify-between gap-3">
            <CardTitle className="text-2xl font-bold text-foreground">{templateName}</CardTitle>
            {titleAction}
          </div>
          <CardDescription>
            Preencha os campos abaixo para gerar um novo documento.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          
          <div className="mb-8 p-4 bg-muted/50 rounded-xl border border-border">
            <div className="space-y-2">
              <Label htmlFor="profile-select" className="text-foreground font-semibold">
                Carregar cadastro de pessoa
              </Label>
              <Select
                value={selectedProfile}
                onValueChange={(value) => {
                  focusFirstMissing.current = value !== "new";
                          setSelectedProfile(value);
                }}
              >
                <SelectTrigger id="profile-select" className="w-full bg-background">
                  <SelectValue placeholder="Selecione uma pessoa" />
                </SelectTrigger>
                <SelectContent
                  onCloseAutoFocus={(event) => {
                    // A person was picked: the focus goes to their first missing field once loaded, not back here
                    if (focusFirstMissing.current) event.preventDefault();
                  }}
                >
                  <SelectItem value="new">-- Em branco (novo cadastro de pessoa) --</SelectItem>
                  {pastGenerations.length > 0 && <SelectSeparator />}
                  <GroupedCadastroSelectItems items={pastGenerations} order={groupOrder} />
                </SelectContent>
              </Select>
            </div>
            {project && (
              <p className="mt-4 text-xs text-muted-foreground">
                Campos do projeto e do proponente preenchidos com <strong className="text-foreground">{project.name}</strong>.
              </p>
            )}
            <div className="space-y-2 mt-4">
              <Label htmlFor="group-picker" className="text-foreground font-semibold">
                Agrupamento
              </Label>
              <GroupPicker
                id="group-picker"
                value={groupName}
                onChange={setGroupName}
                groupNames={groupNames}
              />
              <p className="text-xs text-muted-foreground">
                Agrupamento ao qual o cadastro desta pessoa pertence (ex.: um espetáculo ou um teatro). Salvo ao gerar o documento.
              </p>
            </div>
          </div>

          <form onSubmit={(event) => handleSubmit(onSubmit)(event)} className="space-y-6" autoComplete="off" noValidate>
            <div className="grid sm:grid-cols-2 gap-6">
              {placeholders.map((p, idx) => {
                const kind = kinds[p.fieldKey];
                const field = register(p.fieldKey);
                const warning = errors[p.fieldKey] ? null : fieldWarning(kind, watchedValues[p.fieldKey] ?? "");
                const isMissing = showMissing && !errors[p.fieldKey] && missing.includes(p.fieldKey);
                const fieldProps = {
                  id: p.fieldKey,
                  placeholder: `Digite ${p.fieldKey.toLowerCase()}`,
                  autoComplete: "off",
                  ...field,
                  ...inputProps(kind),
                  onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                    editedKeys.current.add(p.fieldKey);
                    // Typed over a picked rubrica: it no longer comes back when another person is loaded
                    if (rubricaId !== "none" && isRubricaField(p.fieldKey)) setRubricaId("none");
                    if (hasMask(kind)) maskInput(event, kind);
                    const result = field.onChange(event);
                    followDerived(p.fieldKey, event.target.value);
                    return result;
                  },
                  onBlur: (event: React.FocusEvent<HTMLInputElement>) => {
                    const completed = completeOnBlur(kind, event.target.value);
                    if (completed !== event.target.value) {
                      setValue(p.fieldKey, completed);
                      followDerived(p.fieldKey, completed);
                    }
                    return field.onBlur(event);
                  },
                  className: errors[p.fieldKey]
                    ? "border-destructive focus-visible:ring-destructive"
                    : isMissing
                      ? "border-amber-500 bg-amber-500/5"
                      : "border-input",
                  onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
                    // Enter goes to the next empty field; it generates only when none is left
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                    const next = nextMissing(fieldKeys, getValues(), p.fieldKey);
                    if (next) {
                      event.preventDefault();
                      setFocus(next);
                    }
                  },
                  tabIndex: idx + 1,
                };
                return (
                <div key={p.fieldKey} className="space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <Label htmlFor={p.fieldKey} className="text-foreground font-medium capitalize">
                      {p.fieldKey.replace(/_/g, " ").toLowerCase()}
                      {derived.some(d => d.key === p.fieldKey) && (
                        <span className="ml-2 text-[10px] font-normal normal-case text-muted-foreground">automático</span>
                      )}
                    </Label>
                    <div className="flex items-center gap-2" title="Salvar este campo no banco de dados para a próxima vez">
                      <span className="text-[10px] text-muted-foreground font-medium uppercase">Salvar</span>
                      <Switch 
                        checked={shouldSaveMap[p.fieldKey]} 
                        onCheckedChange={(checked) => toggleSave(p.fieldKey, checked)}
                        tabIndex={placeholders.length + 2 + idx}
                      />
                    </div>
                  </div>
                  
                  {offerRubricas && isRubricaCodeField(p.fieldKey) ? (
                    // The project's rubricas, offered while in the field; picking fills code and name
                    <SuggestInput
                      {...fieldProps}
                      suggestions={rubricaSuggestions}
                      onPick={pickRubrica}
                      emptyText="Nenhuma rubrica encontrada."
                    />
                  ) : (
                    <Input {...fieldProps} />
                  )}
                  
                  {p.fieldKey === nameKey && nameChanged && selectedPerson && (
                    <fieldset className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-2 text-sm">
                      <legend className="sr-only">O que fazer com o novo nome</legend>
                      <p className="text-foreground">
                        Você mudou o nome de <strong>{selectedPerson.name}</strong>. Ao gerar:
                      </p>
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="name-change"
                          className="mt-1 accent-primary"
                          checked={nameChange === "rename"}
                          onChange={() => setNameChange("rename")}
                        />
                        <span>Renomear esta pessoa</span>
                      </label>
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="name-change"
                          className="mt-1 accent-primary"
                          checked={nameChange === "new"}
                          onChange={() => setNameChange("new")}
                        />
                        <span>Criar uma pessoa nova, mantendo {selectedPerson.name}</span>
                      </label>
                    </fieldset>
                  )}

                  {isMissing && (
                    <p className="text-xs font-medium text-amber-600 dark:text-amber-400">falta preencher</p>
                  )}

                  {errors[p.fieldKey] && (
                    <p className="text-xs text-destructive font-medium">{errors[p.fieldKey]?.message as string}</p>
                  )}
                  {warning && (
                    <p className="text-xs font-medium text-amber-600 dark:text-amber-400">{warning}</p>
                  )}
                </div>
                );
              })}
            </div>

            <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border">
              <div className="text-sm text-muted-foreground flex items-center gap-2">
                <Settings2 className="w-4 h-4" />
                <span>Confira os dados antes de gerar o documento.</span>
              </div>
              <Button 
                  type="submit" 
                  size="lg" 
                  className="w-full sm:w-auto px-10 shadow-md hover:shadow-lg transition-all" 
                  disabled={isSubmitting}
                  tabIndex={placeholders.length + 1}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Gerando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Salvar e Gerar
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

/** Formats the input in place as it is typed, before react-hook-form reads it. */
function maskInput(event: React.ChangeEvent<HTMLInputElement>, kind: FieldKind) {
  const input = event.target;
  const { inputType, data } = event.nativeEvent as InputEvent;
  const { value, caret } = applyMask(kind, input.value, input.selectionStart ?? input.value.length, { inputType, data });
  if (value !== input.value) {
    input.value = value;
    input.setSelectionRange(caret, caret);
  }
}
