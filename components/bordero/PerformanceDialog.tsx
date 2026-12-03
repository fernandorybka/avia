"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  audienceOf,
  boxOfficeOf,
  COUNT_FIELDS,
  emptyPerformance,
  FIELD_LABELS,
  MONEY_FIELDS,
  parseSheetAmount,
  parseSheetCount,
  resultOf,
  TEXT_FIELDS,
  type BorderoPerformance,
  type PerformanceInput,
} from "@/lib/bordero";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";
import { savePerformanceAction } from "@/services/bordero-actions";

export type BorderoSuggestions = {
  shows: string[];
  cities: string[];
  venues: string[];
  kinds: string[];
  events: string[];
};

type CountField = (typeof COUNT_FIELDS)[number];
type MoneyField = (typeof MONEY_FIELDS)[number];
type FormState = Record<keyof PerformanceInput, string>;

function moneyText(value: number): string {
  return value ? value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
}

function toForm(input: PerformanceInput): FormState {
  const form = { showName: input.showName, date: input.date } as FormState;
  for (const field of TEXT_FIELDS) form[field] = input[field];
  for (const field of COUNT_FIELDS) form[field] = input[field] ? String(input[field]) : "";
  for (const field of MONEY_FIELDS) form[field] = moneyText(input[field]);
  return form;
}

/** Form → input, or the label of the first field that isn't a number. */
function fromForm(form: FormState): { input: PerformanceInput; invalid: string | null } {
  const input = emptyPerformance(form.showName.trim());
  input.date = form.date;
  for (const field of TEXT_FIELDS) input[field] = form[field].trim();
  let invalid: string | null = null;
  for (const field of COUNT_FIELDS) {
    const value = parseSheetCount(form[field]);
    if (value === null) invalid ??= FIELD_LABELS[field];
    else input[field] = value;
  }
  for (const field of MONEY_FIELDS) {
    const value = parseSheetAmount(form[field]);
    if (value === null) invalid ??= FIELD_LABELS[field];
    else input[field] = value;
  }
  return { input, invalid };
}

/** What a new performance starts with: the context of the previous one, without its numbers. */
export function templateFrom(previous: BorderoPerformance | undefined): Partial<PerformanceInput> {
  if (!previous) return {};
  const { showName, time, city, venue, kind, event, conditions, fullPrice, halfPrice } = previous;
  return { showName, time, city, venue, kind, event, conditions, fullPrice, halfPrice };
}

export function PerformanceDialog({
  performance,
  template,
  suggestions,
  trigger,
}: {
  performance?: BorderoPerformance;
  template?: Partial<PerformanceInput>;
  suggestions: BorderoSuggestions;
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const defaults = () => toForm(performance ?? { ...emptyPerformance(), ...template, date: "" });
  const [form, setForm] = useState<FormState>(defaults);

  const { input, invalid } = fromForm(form);
  const set = (field: keyof PerformanceInput) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!input.showName) return toast.error("Informe o espetáculo.");
    if (!input.date) return toast.error("Informe a data.");
    if (invalid) return toast.error(`${invalid}: valor inválido.`);

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof savePerformanceAction>>;
      try {
        result = await savePerformanceAction(performance?.id ?? null, input);
      } catch {
        toast.error("Não foi possível falar com o servidor. Confira a conexão e tente de novo.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(performance ? "Apresentação atualizada" : "Apresentação registrada");
      setOpen(false);
      router.refresh();
    });
  };

  const text = (field: (typeof TEXT_FIELDS)[number] | "showName", label: string, list?: string[], className?: string) => (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={`${id}-${field}`}>{label}</Label>
      <Input id={`${id}-${field}`} value={form[field]} onChange={set(field)} list={list ? `${id}-${field}-list` : undefined} autoComplete="off" />
      {list && (
        <datalist id={`${id}-${field}-list`}>
          {list.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      )}
    </div>
  );

  const number = (field: CountField | MoneyField, label: string, money = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-${field}`}>{label}</Label>
      <Input
        id={`${id}-${field}`}
        value={form[field]}
        onChange={set(field)}
        inputMode={money ? "decimal" : "numeric"}
        placeholder={money ? "0,00" : "0"}
        aria-invalid={(money ? parseSheetAmount(form[field]) : parseSheetCount(form[field])) === null}
        className="tabular-nums"
      />
    </div>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setForm(defaults());
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{performance ? "Editar apresentação" : "Nova apresentação"}</DialogTitle>
          <DialogDescription>Os totais são calculados a partir das contagens e valores.</DialogDescription>
        </DialogHeader>

        <form id={`${id}-form`} onSubmit={submit} className="space-y-5">
          <fieldset className="grid gap-3 sm:grid-cols-4">
            {text("showName", "Espetáculo", suggestions.shows, "sm:col-span-2")}
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-date`}>Data</Label>
              <Input id={`${id}-date`} type="date" value={form.date} onChange={set("date")} required />
            </div>
            {text("time", "Horário")}
            {text("city", "Cidade", suggestions.cities)}
            {text("venue", "Local", suggestions.venues, "sm:col-span-3")}
            {text("kind", "Tipo", suggestions.kinds)}
            {text("event", "Evento (temporada, festival…)", suggestions.events, "sm:col-span-3")}
            <div className="space-y-1.5 sm:col-span-4">
              <Label htmlFor={`${id}-conditions`}>Condições</Label>
              <Input
                id={`${id}-conditions`}
                value={form.conditions}
                onChange={set("conditions")}
                placeholder="Ex.: 30% da bilheteria para o espaço"
              />
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-foreground">Público</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {number("fullCount", "Inteiras")}
              {number("halfCount", "Meias")}
              {number("pqpCount", "Pagantes PQP")}
              {number("freeCount", "Franca")}
              {number("guestCount", "Convites")}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-foreground">Bilheteria e divisão</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {number("fullPrice", "Valor inteira (R$)", true)}
              {number("halfPrice", "Valor meia (R$)", true)}
              {number("pqpAmount", "Arrecadado PQP (R$)", true)}
              {number("venueShare", "Ficou com o espaço (R$)", true)}
              {number("expenses", "Gastos (R$)", true)}
              {number("fee", "Cachê (R$)", true)}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <Label htmlFor={`${id}-notes`}>Observações</Label>
            <Textarea id={`${id}-notes`} value={form.notes} onChange={set("notes")} rows={2} />
          </div>

          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted/60 p-3 text-center" aria-live="polite">
            <div>
              <dt className="text-xs text-muted-foreground">Público</dt>
              <dd className="text-lg font-semibold tabular-nums text-foreground">{audienceOf(input)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Bilheteria</dt>
              <dd className="text-lg font-semibold tabular-nums text-foreground">{formatPrice(boxOfficeOf(input))}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Resultado</dt>
              <dd className="text-lg font-semibold tabular-nums text-foreground">{formatPrice(resultOf(input))}</dd>
            </div>
          </dl>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button type="submit" form={`${id}-form`} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
