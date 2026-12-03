"use client";

import { Fragment, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, FileText, Pencil, Plus, Rows3, Search, Table2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ConfirmDeleteButton, EditableCell } from "@/components/shared/editable";
import {
  audienceOf,
  boxOfficeOf,
  comparePerformances,
  formatAudience,
  formatDateBR,
  numberPerformances,
  performancesToCsv,
  performancesToMarkdown,
  resultOf,
  suggestions as suggest,
  totalsOf,
  type BorderoPerformance,
  type BorderoShow,
} from "@/lib/bordero";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";
import { useStoredFlag } from "@/lib/use-stored-flag";
import { deletePerformanceAction, deleteShowAction, renameShowAction } from "@/services/bordero-actions";
import { PerformanceDialog, templateFrom, type BorderoSuggestions } from "./PerformanceDialog";

function download(content: string, type: string, extension: "csv" | "md") {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bordero-${new Date().toISOString().slice(0, 10)}.${extension}`;
  link.click();
  URL.revokeObjectURL(url);
}

// BOM so Excel detects UTF-8 accents
const downloadCsv = (performances: BorderoPerformance[]) => download("\uFEFF" + performancesToCsv(performances), "text/csv", "csv");

export function buildSuggestions(shows: BorderoShow[], performances: BorderoPerformance[]): BorderoSuggestions {
  return {
    shows: shows.map((show) => show.name),
    cities: suggest(performances.map((p) => p.city)),
    venues: suggest(performances.map((p) => p.venue)),
    kinds: suggest([...performances.map((p) => p.kind), "Temporada", "Festival", "Ocupação", "Circulação", "Sesc", "Evento"]),
    events: suggest(performances.map((p) => p.event)),
  };
}

type SortKey = "date" | "show" | "city" | "venue" | "kind" | "event" | "audience" | "boxOffice" | "result";

type Column = {
  key: string;
  label: string;
  title?: string;
  numeric?: boolean;
  detail?: boolean;
  /** R$ column, hidden when the "Valores" switch is off */
  money?: boolean;
  /** Max width of a text column (truncated, full text on hover) */
  width?: string;
  sort?: SortKey;
  cell: (p: BorderoPerformance, number: number) => React.ReactNode;
  total?: (rows: BorderoPerformance[]) => React.ReactNode;
};

const sum = (rows: BorderoPerformance[], value: (p: BorderoPerformance) => number) => rows.reduce((acc, p) => acc + value(p), 0);
// Plain "1.234,56": the "R$" is in the header tooltip, so it isn't repeated in every cell
const amount = (value: number) => value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (value: number) => (value ? amount(value) : <span className="text-muted-foreground/50">—</span>);
const qty = (value: number) => (value ? value : <span className="text-muted-foreground/50">—</span>);

const COLUMNS: Column[] = [
  { key: "number", label: "#", title: "Número da apresentação do espetáculo", numeric: true, cell: (_, n) => <span className="text-muted-foreground">{n}</span> },
  {
    key: "date",
    label: "Data",
    sort: "date",
    cell: (p) => (
      <>
        {formatDateBR(p.date)}
        {p.time && <span className="ml-1.5 text-xs text-muted-foreground">{p.time}</span>}
      </>
    ),
  },
  { key: "show", label: "Espetáculo", sort: "show", width: "max-w-[140px]", cell: (p) => p.showName },
  { key: "city", label: "Cidade", sort: "city", width: "max-w-[100px]", cell: (p) => p.city },
  { key: "venue", label: "Local", sort: "venue", width: "max-w-[140px]", cell: (p) => p.venue },
  { key: "kind", label: "Tipo", sort: "kind", width: "max-w-[88px]", cell: (p) => p.kind },
  { key: "event", label: "Evento", sort: "event", width: "max-w-[120px]", cell: (p) => p.event },
  { key: "conditions", label: "Condições", detail: true, width: "max-w-[200px]", cell: (p) => <span className="text-muted-foreground">{p.conditions}</span> },
  { key: "free", label: "Franca", numeric: true, detail: true, cell: (p) => qty(p.freeCount), total: (r) => sum(r, (p) => p.freeCount) },
  { key: "pqpCount", label: "PQP pag.", title: "Pagantes no pague quanto puder", numeric: true, detail: true, cell: (p) => qty(p.pqpCount), total: (r) => sum(r, (p) => p.pqpCount) },
  { key: "pqpAmount", label: "PQP R$", title: "Em R$", numeric: true, money: true, detail: true, cell: (p) => money(p.pqpAmount), total: (r) => money(sum(r, (p) => p.pqpAmount)) },
  { key: "full", label: "Inteiras", numeric: true, detail: true, cell: (p) => qty(p.fullCount), total: (r) => sum(r, (p) => p.fullCount) },
  { key: "half", label: "Meias", numeric: true, detail: true, cell: (p) => qty(p.halfCount), total: (r) => sum(r, (p) => p.halfCount) },
  { key: "guest", label: "Convites", numeric: true, detail: true, cell: (p) => qty(p.guestCount), total: (r) => sum(r, (p) => p.guestCount) },
  { key: "fullPrice", label: "Vl. inteira", title: "Em R$", numeric: true, money: true, detail: true, cell: (p) => money(p.fullPrice) },
  { key: "halfPrice", label: "Vl. meia", title: "Em R$", numeric: true, money: true, detail: true, cell: (p) => money(p.halfPrice) },
  { key: "audience", label: "Público", numeric: true, sort: "audience", cell: (p) => audienceOf(p), total: (r) => formatAudience(sum(r, audienceOf)) },
  { key: "boxOffice", label: "Bilheteria", title: "Em R$", numeric: true, money: true, sort: "boxOffice", cell: (p) => money(boxOfficeOf(p)), total: (r) => money(sum(r, boxOfficeOf)) },
  { key: "venueShare", label: "Espaço", title: "Ficou com o espaço, em R$", numeric: true, money: true, cell: (p) => money(p.venueShare), total: (r) => money(sum(r, (p) => p.venueShare)) },
  { key: "expenses", label: "Gastos", title: "Em R$", numeric: true, money: true, cell: (p) => money(p.expenses), total: (r) => money(sum(r, (p) => p.expenses)) },
  { key: "fee", label: "Cachê", title: "Em R$", numeric: true, money: true, cell: (p) => money(p.fee), total: (r) => money(sum(r, (p) => p.fee)) },
  { key: "result", label: "Resultado", title: "Em R$", numeric: true, money: true, sort: "result", cell: (p) => <span className="font-medium text-foreground">{amount(resultOf(p))}</span>, total: (r) => amount(totalsOf(r).result) },
];

const SORT_VALUE: Record<SortKey, (p: BorderoPerformance) => string | number> = {
  date: (p) => `${p.date} ${p.time}`,
  show: (p) => p.showName,
  city: (p) => p.city,
  venue: (p) => p.venue,
  kind: (p) => p.kind,
  event: (p) => p.event,
  audience: audienceOf,
  boxOffice: boxOfficeOf,
  result: resultOf,
};

const ALL = "__all";

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full sm:w-auto sm:min-w-36" aria-label={`Filtrar por ${label.toLowerCase()}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: todos</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const fold = (text: string) => text.trim().toLocaleLowerCase("pt-BR");

export function PerformanceList({ shows, performances }: { shows: BorderoShow[]; performances: BorderoPerformance[] }) {
  const [showId, setShowId] = useState(ALL);
  const [year, setYear] = useState(ALL);
  const [kind, setKind] = useState(ALL);
  const [city, setCity] = useState(ALL);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "date", desc: true });
  const [byYear, setByYear] = useState(true);
  const [detailed, setDetailed] = useState(false);
  const [compact, setCompact] = useStoredFlag("avia:bordero-compact");
  const [hideValues, setHideValues] = useStoredFlag("avia:bordero-hide-values");

  const suggestions = buildSuggestions(shows, performances);
  const numbers = numberPerformances(performances);
  const years = [...new Set(performances.map((p) => p.date.slice(0, 4)))].sort().reverse();

  const visible = performances.filter(
    (p) =>
      (showId === ALL || p.showId === showId) &&
      (year === ALL || p.date.startsWith(year)) &&
      (kind === ALL || fold(p.kind) === kind) &&
      (city === ALL || fold(p.city) === city) &&
      (!query || matchesSearch(`${p.showName} ${p.event} ${p.kind} ${p.city} ${p.venue} ${p.conditions} ${p.notes} ${formatDateBR(p.date)}`, query))
  );

  const value = SORT_VALUE[sort.key];
  const sorted = [...visible].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR", { numeric: true });
    return (sort.desc ? -order : order) || comparePerformances(b, a);
  });

  // Year sections follow the date direction; inside each year rows keep the chosen sort
  const sections: { year: string | null; rows: BorderoPerformance[] }[] = byYear
    ? [...new Set(sorted.map((p) => p.date.slice(0, 4)))]
        .sort((a, b) => (sort.key === "date" && !sort.desc ? a.localeCompare(b) : b.localeCompare(a)))
        .map((y) => ({ year: y, rows: sorted.filter((p) => p.date.startsWith(y)) }))
    : [{ year: null, rows: sorted }];

  const columns = COLUMNS.filter((column) => (detailed || !column.detail) && !(hideValues && column.money));
  const latest = [...performances].filter((p) => showId === ALL || p.showId === showId).sort(comparePerformances).at(-1);
  const filtered = showId !== ALL || year !== ALL || kind !== ALL || city !== ALL || query !== "";

  if (performances.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-dashed bg-card p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">Nenhuma apresentação ainda</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Registre a primeira apresentação ou traga o histórico da planilha antiga de uma vez.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <PerformanceDialog suggestions={suggestions} trigger={<Button><Plus />Nova apresentação</Button>} />
            <Button asChild variant="outline">
              <Link href="/bordero/importar"><Upload />Importar da planilha</Link>
            </Button>
          </div>
        </div>
        {shows.length > 0 && <ShowsManager shows={shows} />}
      </div>
    );
  }

  const headerCell = (column: Column) => {
    const active = column.sort === sort.key;
    const Icon = active ? (sort.desc ? ArrowDown : ArrowUp) : ArrowUpDown;
    return (
      <th
        key={column.key}
        scope="col"
        title={column.title}
        aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}
        className={cn("whitespace-nowrap px-2 py-2 font-medium", column.numeric ? "text-right" : "text-left")}
      >
        {column.sort ? (
          <button
            type="button"
            onClick={() => setSort((current) => ({ key: column.sort!, desc: current.key === column.sort ? !current.desc : column.numeric || column.sort === "date" }))}
            className={cn("inline-flex cursor-pointer items-center gap-1 hover:text-foreground", active && "text-foreground", column.numeric && "flex-row-reverse")}
          >
            {column.label}
            <Icon className={cn("size-3", !active && "opacity-40")} aria-hidden />
          </button>
        ) : (
          column.label
        )}
      </th>
    );
  };

  const totalsRow = (rows: BorderoPerformance[], label: string, className: string) => (
    <tr className={className}>
      <th scope="row" colSpan={columns.findIndex((column) => column.total)} className="px-2 py-2 text-left font-semibold">
        {label}
        <span className="ml-2 font-normal text-muted-foreground">
          {rows.length} {rows.length === 1 ? "apresentação" : "apresentações"}
        </span>
      </th>
      {columns.slice(columns.findIndex((column) => column.total)).map((column) => (
        <td key={column.key} className="whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums">
          {column.total?.(rows)}
        </td>
      ))}
      <td />
    </tr>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Espetáculo" value={showId} onChange={setShowId} options={shows.filter((show) => show.performances > 0).map((show) => ({ value: show.id, label: show.name }))} />
        <FilterSelect label="Ano" value={year} onChange={setYear} options={years.map((y) => ({ value: y, label: y }))} />
        <FilterSelect label="Tipo" value={kind} onChange={setKind} options={suggest(performances.map((p) => p.kind)).map((k) => ({ value: fold(k), label: k }))} />
        <FilterSelect label="Cidade" value={city} onChange={setCity} options={suggest(performances.map((p) => p.city)).map((c) => ({ value: fold(c), label: c }))} />
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar…" aria-label="Buscar apresentações" className="pl-9" />
        </div>
        {filtered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowId(ALL);
              setYear(ALL);
              setKind(ALL);
              setCity(ALL);
              setQuery("");
            }}
          >
            <X />
            Limpar
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div role="radiogroup" aria-label="Visão" className="flex gap-1 rounded-lg bg-muted p-1">
          {([
            { compact: false, label: "Planilha", icon: Table2 },
            { compact: true, label: "Compacta", icon: Rows3 },
          ] as const).map((option) => (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={compact === option.compact}
              onClick={() => {
                setCompact(option.compact);
                // The compact view has no money, so it can't stay sorted by it
                if (option.compact && (sort.key === "boxOffice" || sort.key === "result")) setSort({ key: "date", desc: true });
              }}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                compact === option.compact ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <option.icon className="size-3.5" aria-hidden />
              {option.label}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={byYear} onCheckedChange={setByYear} />
          Por ano
        </label>
        {!compact && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={detailed} onCheckedChange={setDetailed} />
            Ingressos e condições
          </label>
        )}
        {!compact && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <Switch checked={!hideValues} onCheckedChange={(show) => setHideValues(!show)} />
            Valores
          </label>
        )}
        {compact && (
          <Select value={`${sort.key}:${sort.desc ? "desc" : "asc"}`} onValueChange={(next) => { const [key, dir] = next.split(":"); setSort({ key: key as SortKey, desc: dir === "desc" }); }}>
            <SelectTrigger size="sm" className="w-auto" aria-label="Ordenar">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date:desc">Mais recentes</SelectItem>
              <SelectItem value="date:asc">Mais antigas</SelectItem>
              <SelectItem value="audience:desc">Maior público</SelectItem>
              <SelectItem value="show:asc">Espetáculo</SelectItem>
              <SelectItem value="city:asc">Cidade</SelectItem>
            </SelectContent>
          </Select>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => downloadCsv(visible)} disabled={visible.length === 0}>
            <Download />
            CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={visible.length === 0}
            title={compact || hideValues ? "Markdown do que está na tela, sem valores" : "Markdown do que está na tela"}
            onClick={() => {
              const filters = [
                showId !== ALL && `Espetáculo: ${shows.find((show) => show.id === showId)?.name}`,
                year !== ALL && `Ano: ${year}`,
                kind !== ALL && `Tipo: ${suggest(performances.map((p) => p.kind)).find((k) => fold(k) === kind)}`,
                city !== ALL && `Cidade: ${suggest(performances.map((p) => p.city)).find((c) => fold(c) === city)}`,
                query && `Busca: "${query}"`,
              ].filter(Boolean);
              const subtitle =
                [`Gerado em ${new Date().toLocaleDateString("pt-BR")}`, filters.length ? `Filtros: ${filters.join(" · ")}` : "Todas as apresentações"].join(
                  ". "
                ) + ".";
              const markdown = performancesToMarkdown(sections.flatMap((section) => section.rows), {
                values: !compact && !hideValues,
                byYear,
                subtitle,
                numbers,
              });
              download(markdown, "text/markdown", "md");
            }}
          >
            <Download />
            MD
          </Button>
          <PerformanceDialog
            suggestions={suggestions}
            template={templateFrom(latest)}
            trigger={
              <Button size="sm">
                <Plus />
                Nova apresentação
              </Button>
            }
          />
        </div>
      </div>

      {compact ? (
        <CompactList sections={sections} numbers={numbers} suggestions={suggestions} />
      ) : (
      <div className="max-h-[75vh] overflow-auto rounded-xl border bg-card shadow-sm">
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <thead className="sticky top-0 z-10 bg-muted text-xs text-muted-foreground [&_th]:border-b">
            <tr>
              {columns.map(headerCell)}
              <th scope="col" className="px-2.5 py-2">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody className="[&_td]:border-b [&_th]:border-b">
            {visible.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} className="py-10 text-center text-muted-foreground">
                  Nada encontrado.
                </td>
              </tr>
            )}
            {sections.map((section) => (
              <Fragment key={section.year ?? "all"}>
                {section.year && totalsRow(section.rows, section.year, "bg-muted/50 text-foreground")}
                {section.rows.map((performance) => (
                  <PerformanceRow
                    key={performance.id}
                    performance={performance}
                    number={numbers.get(performance.id) ?? 0}
                    columns={columns}
                    suggestions={suggestions}
                  />
                ))}
              </Fragment>
            ))}
          </tbody>
          {visible.length > 0 && (
            <tfoot className="sticky bottom-0 bg-card text-foreground [&_td]:border-t-2 [&_th]:border-t-2">
              {totalsRow(visible, "Total", "")}
            </tfoot>
          )}
        </table>
      </div>
      )}

      <ShowsManager shows={shows} />
    </div>
  );
}

function PerformanceRow({
  performance: p,
  number,
  columns,
  suggestions,
}: {
  performance: BorderoPerformance;
  number: number;
  columns: Column[];
  suggestions: BorderoSuggestions;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <tr className={cn("hover:bg-muted/40", pending && "opacity-50")}>
      {columns.map((column) => {
        const content = column.cell(p, number);
        return (
        <td
          key={column.key}
          className={cn(
            "px-2 py-1.5 whitespace-nowrap",
            column.numeric ? "text-right tabular-nums" : cn("truncate", column.width),
            column.key === "date" && "tabular-nums"
          )}
          title={typeof content === "string" && content ? content : undefined}
        >
          {content}
        </td>
        );
      })}
      <td className="whitespace-nowrap px-0.5 py-0.5 text-right">
        <RowActions performance={p} suggestions={suggestions} onPending={startTransition} />
      </td>
    </tr>
  );
}

function RowActions({
  performance: p,
  suggestions,
  onPending,
}: {
  performance: BorderoPerformance;
  suggestions: BorderoSuggestions;
  onPending: React.TransitionStartFunction;
}) {
  const router = useRouter();
  return (
    <span className="inline-flex items-center">
      <Button asChild variant="ghost" size="icon-sm" aria-label="Ver borderô">
        <Link href={`/bordero/${p.id}`}>
          <FileText />
        </Link>
      </Button>
      <PerformanceDialog
        performance={p}
        suggestions={suggestions}
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label="Editar apresentação">
            <Pencil />
          </Button>
        }
      />
      <ConfirmDeleteButton
        label="Excluir apresentação"
        onConfirm={() =>
          onPending(async () => {
            const result = await deletePerformanceAction(p.id);
            if (result.ok) {
              toast.info(`Apresentação de ${formatDateBR(p.date)} excluída`);
              router.refresh();
            } else toast.error(result.error);
          })
        }
      />
    </span>
  );
}

function ticketSummary(p: BorderoPerformance): string {
  return [
    [p.fullCount, "inteira", "inteiras"],
    [p.halfCount, "meia", "meias"],
    [p.pqpCount, "PQP", "PQP"],
    [p.freeCount, "franca", "franca"],
    [p.guestCount, "convite", "convites"],
  ]
    .filter(([count]) => (count as number) > 0)
    .map(([count, one, many]) => `${count} ${count === 1 ? one : many}`)
    .join(" · ");
}

/** Middle ground between blocks and the spreadsheet: one performance in two lines, no money. */
function CompactList({
  sections,
  numbers,
  suggestions,
}: {
  sections: { year: string | null; rows: BorderoPerformance[] }[];
  numbers: Map<string, number>;
  suggestions: BorderoSuggestions;
}) {
  const rows = sections.flatMap((section) => section.rows);
  if (rows.length === 0) {
    return <p className="rounded-xl border bg-card py-10 text-center text-sm text-muted-foreground">Nada encontrado.</p>;
  }

  const summary = (items: BorderoPerformance[]) =>
    `${items.length} ${items.length === 1 ? "apresentação" : "apresentações"} · ${formatAudience(sum(items, audienceOf))} pessoas`;

  return (
    <div className="overflow-clip rounded-xl border bg-card shadow-sm">
      <ul>
        {sections.map((section) => (
          <Fragment key={section.year ?? "all"}>
            {section.year && (
              <li className="sticky top-16 z-10 flex items-baseline gap-2 border-b bg-muted px-4 py-2 text-sm">
                <span className="font-semibold text-foreground">{section.year}</span>
                <span className="text-xs text-muted-foreground">{summary(section.rows)}</span>
              </li>
            )}
            {section.rows.map((performance) => (
              <CompactRow key={performance.id} performance={performance} number={numbers.get(performance.id) ?? 0} suggestions={suggestions} />
            ))}
          </Fragment>
        ))}
      </ul>
      <p className="flex items-baseline gap-2 border-t-2 px-4 py-2.5 text-sm">
        <span className="font-semibold text-foreground">Total</span>
        <span className="text-xs text-muted-foreground">{summary(rows)}</span>
      </p>
    </div>
  );
}

function CompactRow({
  performance: p,
  number,
  suggestions,
}: {
  performance: BorderoPerformance;
  number: number;
  suggestions: BorderoSuggestions;
}) {
  const [pending, startTransition] = useTransition();
  const place = [p.venue, p.city].filter(Boolean).join(", ");
  const tickets = ticketSummary(p);

  return (
    <li className={cn("flex items-center gap-3 border-b px-4 py-3 last:border-b-0 hover:bg-muted/40", pending && "opacity-50")}>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline gap-2.5">
          <span className="shrink-0 tabular-nums text-foreground">{formatDateBR(p.date)}</span>
          {p.time && <span className="shrink-0 text-sm text-muted-foreground">{p.time}</span>}
          <span className="min-w-0 truncate">
            <span className="font-medium text-foreground">{p.showName}</span>
            {p.event && <span className="text-muted-foreground"> · {p.event}</span>}
          </span>
          {p.kind && (
            <span className="hidden shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary sm:inline">{p.kind}</span>
          )}
        </div>
        <div className="flex gap-2.5 truncate text-sm text-muted-foreground">
          <span className="shrink-0 tabular-nums">#{number}</span>
          <span className="truncate">{[place, tickets].filter(Boolean).join("  ·  ")}</span>
        </div>
      </div>
      <span className="shrink-0 text-right tabular-nums">
        <span className="text-lg font-semibold text-foreground">{audienceOf(p)}</span>
        <span className="ml-1 text-sm text-muted-foreground">pessoas</span>
      </span>
      <RowActions performance={p} suggestions={suggestions} onPending={startTransition} />
    </li>
  );
}

function ShowsManager({ shows }: { shows: BorderoShow[] }) {
  const router = useRouter();

  return (
    <details className="rounded-2xl border bg-card shadow-sm">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-foreground">Espetáculos ({shows.length})</summary>
      <ul className="divide-y border-t">
        {shows.map((show) => (
          <li key={show.id} className="flex items-center gap-3 px-4 py-2 text-sm">
            <EditableCell
              value={show.name}
              aria-label={`Nome do espetáculo ${show.name}`}
              className="flex-1 font-medium"
              onSave={async (next) => {
                const result = await renameShowAction(show.id, next);
                if (result.ok) router.refresh();
                return result;
              }}
            />
            <span className="text-xs tabular-nums text-muted-foreground">
              {show.performances} {show.performances === 1 ? "apresentação" : "apresentações"}
            </span>
            {show.performances === 0 ? (
              <ConfirmDeleteButton
                label="Excluir espetáculo"
                onConfirm={async () => {
                  const result = await deleteShowAction(show.id);
                  if (result.ok) router.refresh();
                  else toast.error(result.error);
                }}
              />
            ) : (
              <span className="w-7" />
            )}
          </li>
        ))}
      </ul>
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Para criar um espetáculo, digite um nome novo ao registrar uma apresentação. Só dá para excluir espetáculos sem apresentações.
      </p>
    </details>
  );
}
