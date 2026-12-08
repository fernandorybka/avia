"use client";

import { useState } from "react";
import {
  DIMENSIONS,
  TABLE_PREVIEW_ROWS,
  isSmallSample,
  nextSort,
  recordGroupKey,
  sortGroups,
  type Dimension,
  type SortColumn,
  type SortState,
} from "@/lib/bordero-analysis";
import { formatAudience, formatDateBR, type BorderoPerformance, type Group } from "@/lib/bordero";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

type Column = { column: SortColumn; label: string; money?: boolean; cell: (group: Group) => React.ReactNode; muted?: boolean };

/** "Detalhar por": one dimension at a time, sorted by its headers; clicking a row cuts the page by it. */
export function Breakdown({
  performances,
  tabs,
  tab,
  sort,
  selectedKey,
  onTabChange,
  onSortChange,
  onSelect,
  onClearCuts,
}: {
  performances: BorderoPerformance[];
  tabs: Dimension[];
  tab: Dimension;
  sort: SortState;
  selectedKey: string | null;
  onTabChange: (tab: Dimension) => void;
  onSortChange: (sort: SortState) => void;
  onSelect: (key: string) => void;
  onClearCuts: () => void;
}) {
  const [showMoney, setShowMoney] = useState(false);
  // "ver todos" belongs to one tab: switching tabs starts from the preview again
  const [expandedTab, setExpandedTab] = useState<Dimension | null>(null);
  const expanded = expandedTab === tab;

  const groups = sortGroups(DIMENSIONS[tab].group(performances), sort);
  const rows = expanded ? groups : groups.slice(0, TABLE_PREVIEW_ROWS);
  const record = recordGroupKey(groups);
  const maxAudience = Math.max(...groups.map((group) => group.audience), 1);
  const withSublabel = tab === "event" || tab === "venue";
  const withStart = tab === "event" || tab === "show";

  const columns: Column[] = [
    ...(withStart
      ? [{ column: "start" as const, label: "Início", muted: true, cell: (g: Group) => (g.firstDate ? formatDateBR(g.firstDate) : "—") }]
      : []),
    { column: "count", label: "Apres.", cell: (g) => g.count },
    {
      column: "audience",
      label: "Público",
      cell: (g) => (
        <span className="flex items-center justify-end gap-2">
          {formatAudience(g.audience)}
          <span className="hidden h-2 w-[110px] overflow-hidden rounded-full bg-muted sm:block" aria-hidden>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(g.audience / maxAudience) * 100}%` }} />
          </span>
        </span>
      ),
    },
    { column: "avgAudience", label: "Média", cell: (g) => formatAudience(g.avgAudience) },
    { column: "boxOffice", label: "Bilheteria", money: true, cell: (g) => formatPrice(g.boxOffice) },
    { column: "fees", label: "Cachê", money: true, cell: (g) => formatPrice(g.fees) },
    {
      column: "result",
      label: "Resultado",
      money: true,
      cell: (g) => <span className={cn(g.result < 0 && "font-medium text-destructive")}>{formatPrice(g.result)}</span>,
    },
    { column: "avgResult", label: "Por apres.", money: true, muted: true, cell: (g) => formatPrice(g.avgResult) },
    { column: "perSpectator", label: "R$/espect.", money: true, muted: true, cell: (g) => formatPrice(g.perSpectator) },
  ];
  const visibleColumns = columns.filter((column) => showMoney || !column.money);

  const counts = Object.fromEntries(tabs.map((key) => [key, DIMENSIONS[key].group(performances).length]));

  const header = (column: SortColumn, label: string, align: "left" | "right") => {
    const active = sort.column === column;
    return (
      <th
        key={column}
        scope="col"
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
        className={cn("px-3 py-2 font-medium whitespace-nowrap", align === "left" ? "text-left" : "text-right")}
      >
        <button
          type="button"
          onClick={() => onSortChange(nextSort(sort, column))}
          className={cn("cursor-pointer hover:text-foreground", active && "text-foreground")}
        >
          {label}
          <span aria-hidden className="ml-0.5 inline-block w-2">
            {active ? (sort.dir === "asc" ? "▴" : "▾") : ""}
          </span>
        </button>
      </th>
    );
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold text-foreground">Detalhar por</h2>
        <button
          type="button"
          onClick={() => setShowMoney((value) => !value)}
          aria-pressed={showMoney}
          className="cursor-pointer rounded-lg border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {showMoney ? "− colunas de dinheiro" : "+ colunas de dinheiro"}
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div role="tablist" aria-label="Detalhar por" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b px-2">
          {tabs.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => onTabChange(key)}
              className={cn(
                "-mb-px shrink-0 cursor-pointer border-b-2 px-3 py-2.5 text-sm transition-colors",
                tab === key ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {DIMENSIONS[key].label}
              <span className="ml-1.5 rounded-full bg-muted px-1.5 py-px text-[11px] tabular-nums text-muted-foreground">{counts[key]}</span>
            </button>
          ))}
        </div>

        {groups.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-sm text-muted-foreground">
            <p>Nenhuma apresentação neste recorte.</p>
            <button type="button" onClick={onClearCuts} className="cursor-pointer font-medium text-foreground underline underline-offset-4">
              limpar recorte
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto" role="tabpanel">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    {header("label", DIMENSIONS[tab].label, "left")}
                    {visibleColumns.map((column) => header(column.column, column.label, "right"))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((group) => {
                    const small = isSmallSample(group);
                    const isRecord = group.key === record;
                    const selected = group.key === selectedKey;
                    return (
                      <tr
                        key={group.key}
                        tabIndex={0}
                        aria-selected={selected}
                        title={`Recortar por ${group.label}`}
                        onClick={() => onSelect(group.key)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelect(group.key);
                          }
                        }}
                        className={cn(
                          "cursor-pointer outline-none hover:bg-muted/30 focus-visible:bg-muted/40",
                          selected && "bg-primary/10 hover:bg-primary/15",
                          small && "text-muted-foreground"
                        )}
                      >
                        <th
                          scope="row"
                          className={cn(
                            "max-w-72 px-3 py-2 text-left",
                            small ? "font-normal" : "font-medium text-foreground",
                            isRecord && "shadow-[inset_3px_0_0_var(--record)]"
                          )}
                        >
                          <span className="flex items-center gap-1.5">
                            {selected && <span aria-hidden className="text-primary">●</span>}
                            <span className="truncate" title={group.label}>{group.label}</span>
                            {isRecord && (
                              <span className="shrink-0 rounded-full bg-record/12 px-1.5 py-px text-[11px] font-semibold text-record">recorde</span>
                            )}
                          </span>
                          {withSublabel && group.sublabel && (
                            <span className="block truncate text-xs font-normal text-muted-foreground">{group.sublabel}</span>
                          )}
                        </th>
                        {visibleColumns.map((column) => (
                          <td
                            key={column.column}
                            className={cn("px-3 py-2 text-right tabular-nums whitespace-nowrap", column.muted && "text-muted-foreground")}
                          >
                            {column.cell(group)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-2.5 text-xs text-muted-foreground">
              <span>
                {rows.length} de {groups.length}
              </span>
              <span className="mr-auto">linha cinza: 1–2 apresentações, média pouco confiável</span>
              {groups.length > TABLE_PREVIEW_ROWS && (
                <button
                  type="button"
                  onClick={() => setExpandedTab(expanded ? null : tab)}
                  className="cursor-pointer font-medium text-foreground underline underline-offset-4"
                >
                  {expanded ? `mostrar só os ${TABLE_PREVIEW_ROWS} primeiros` : `ver todos (${groups.length})`}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
