"use client";

import { useState } from "react";
import {
  formatAudience,
  formatDateBR,
  groupByCity,
  groupByEvent,
  groupByKind,
  groupByShow,
  groupByVenue,
  groupByYear,
  groupPerformances,
  totalsOf,
  type BorderoPerformance,
  type BorderoShow,
  type Group,
} from "@/lib/bordero";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ShowFilter } from "./ShowFilter";

function compactPrice(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export function BorderoAnalysis({ shows, performances }: { shows: BorderoShow[]; performances: BorderoPerformance[] }) {
  const [showId, setShowId] = useState<string | null>(null);
  const visible = showId ? performances.filter((p) => p.showId === showId) : performances;
  const totals = totalsOf(visible);

  if (performances.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Ainda não há apresentações para analisar.</p>;
  }

  const byCount = (a: Group, b: Group) => b.count - a.count || b.audience - a.audience;
  const firstYear = totals.firstDate?.slice(0, 4);
  const lastYear = totals.lastDate?.slice(0, 4);

  return (
    <div className="space-y-8">
      <ShowFilter shows={shows} value={showId} onChange={setShowId} />

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatTile label="Apresentações" value={String(totals.count)} note={firstYear === lastYear ? firstYear : `${firstYear}–${lastYear}`} />
        <StatTile label="Público" value={formatAudience(totals.audience)} note={`média de ${formatAudience(totals.avgAudience)} por apresentação`} />
        <StatTile label="Bilheteria" value={compactPrice(totals.boxOffice)} note={`${formatPrice(totals.perSpectator)} por espectador`} />
        <StatTile label="Cachês" value={compactPrice(totals.fees)} />
        <StatTile label="Espaço e gastos" value={compactPrice(totals.venueShare + totals.expenses)} note="descontados do resultado" />
        <StatTile label="Resultado" value={compactPrice(totals.result)} note={`média de ${formatPrice(totals.avgResult)} por apresentação`} />
      </section>

      <TimeChart performances={visible} />

      <GroupTable
        title="Por temporada / evento"
        description="O que era a aba Totais da planilha."
        groups={groupByEvent(visible)}
        firstColumn="Evento"
        showSublabel={!showId}
        detailed
      />

      {!showId && <GroupTable title="Por espetáculo" groups={groupByShow(visible).sort(byCount)} firstColumn="Espetáculo" detailed />}

      <div className="grid gap-8 lg:grid-cols-2">
        <GroupTable title="Por tipo" groups={groupByKind(visible).sort(byCount)} firstColumn="Tipo" />
        <GroupTable title="Por cidade" groups={groupByCity(visible).sort(byCount)} firstColumn="Cidade" />
      </div>

      <GroupTable title="Por local" groups={groupByVenue(visible).sort(byCount)} firstColumn="Local" showSublabel />
    </div>
  );
}

function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-foreground">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function emptyGroup(key: string, label: string): Group {
  return { ...totalsOf([]), key, label, performances: [] };
}

/** Empty years/months still take their place on the time axis, so gaps (e.g. 2020) show as gaps. */
function fillPeriods(groups: Group[], step: "year" | "month"): Group[] {
  if (groups.length < 2) return groups;
  const byKey = new Map(groups.map((group) => [group.key, group]));
  const filled: Group[] = [];
  if (step === "year") {
    for (let year = Number(groups[0].key); year <= Number(groups.at(-1)!.key); year++) {
      filled.push(byKey.get(String(year)) ?? emptyGroup(String(year), String(year)));
    }
    return filled;
  }
  let [year, month] = groups[0].key.split("-").map(Number);
  const [lastYear, lastMonth] = groups.at(-1)!.key.split("-").map(Number);
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    filled.push(byKey.get(key) ?? emptyGroup(key, `${MONTHS[month - 1]}/${year}`));
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
  }
  return filled;
}

const GRANULARITIES = {
  year: {
    label: "Ano",
    groups: (performances: BorderoPerformance[]) => fillPeriods(groupByYear(performances), "year"),
    tick: (group: Group) => group.label,
  },
  month: {
    label: "Mês",
    groups: (performances: BorderoPerformance[]) =>
      fillPeriods(
        groupPerformances(
          performances,
          (p) => p.date.slice(0, 7),
          (p) => ({ label: `${MONTHS[Number(p.date.slice(5, 7)) - 1]}/${p.date.slice(0, 4)}` })
        ),
        "month"
      ),
    // A tick at each January (and the first bar), labelled with the year
    tick: (group: Group, index: number) => (index === 0 || group.key.endsWith("-01") ? group.key.slice(0, 4) : ""),
  },
  performance: {
    label: "Apresentação",
    groups: (performances: BorderoPerformance[]) =>
      groupPerformances(
        performances,
        (p) => p.id,
        (p) => ({ label: formatDateBR(p.date), sublabel: [p.showName, p.venue || p.city].filter(Boolean).join(" · ") })
      ),
    // A tick at the first performance of each year
    tick: (group: Group, index: number, groups: Group[]) =>
      index === 0 || groups[index - 1].label.slice(-4) !== group.label.slice(-4) ? group.label.slice(-4) : "",
  },
} as const;

type Granularity = keyof typeof GRANULARITIES;

const METRICS = {
  audience: { label: "Público", value: (g: Group) => g.audience, format: (v: number) => `${formatAudience(v)} pessoas` },
  result: { label: "Resultado", value: (g: Group) => g.result, format: (v: number) => formatPrice(v) },
  count: { label: "Apresentações", value: (g: Group) => g.count, format: (v: number) => `${v} ${v === 1 ? "apresentação" : "apresentações"}` },
} as const;

type Metric = keyof typeof METRICS;

function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-lg bg-muted p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            value === option.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** One series, one hue: bars grow from a shared baseline; exact values live in the tooltip and the tables. */
function TimeChart({ performances }: { performances: BorderoPerformance[] }) {
  const [metric, setMetric] = useState<Metric>("audience");
  const [granularity, setGranularity] = useState<Granularity>("year");
  const { value, format, label } = METRICS[metric];
  const period = GRANULARITIES[granularity];
  const groups = period.groups(performances);
  const max = Math.max(...groups.map((group) => Math.max(value(group), 0)), 1);
  const dense = groups.length > 40;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold text-foreground">
          {label} por {period.label.toLowerCase()}
        </h2>
        <Segmented
          label="Medida"
          value={metric}
          onChange={setMetric}
          options={(Object.keys(METRICS) as Metric[])
            .filter((key) => !(granularity === "performance" && key === "count"))
            .map((key) => ({ value: key, label: METRICS[key].label }))}
        />
        <Segmented
          label="Granularidade"
          value={granularity}
          onChange={(next) => {
            setGranularity(next);
            if (next === "performance" && metric === "count") setMetric("audience");
          }}
          options={(Object.keys(GRANULARITIES) as Granularity[]).map((key) => ({ value: key, label: GRANULARITIES[key].label }))}
        />
      </div>

      <div className="rounded-2xl border bg-card p-4 pt-10 shadow-sm">
        <div className={cn("flex h-52 items-end border-b border-border", dense ? "gap-px" : "gap-[2px]")} role="list" aria-label={`${label} por ${period.label.toLowerCase()}`}>
          {groups.map((group, index) => {
            const amount = value(group);
            const height = (Math.max(amount, 0) / max) * 100;
            const edge = index < groups.length * 0.15 ? "left-0" : index > groups.length * 0.85 ? "right-0" : "left-1/2 -translate-x-1/2";
            return (
              <div
                key={group.key}
                role="listitem"
                tabIndex={0}
                aria-label={`${group.label}: ${format(amount)}`}
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none"
              >
                <div
                  className={cn(
                    "w-full max-w-14 bg-primary/80 transition-colors group-hover:bg-primary group-focus-visible:bg-primary",
                    dense ? "rounded-t-[2px]" : "rounded-t-[4px]"
                  )}
                  style={{ height: `${height}%`, minHeight: amount > 0 ? 2 : 0 }}
                />
                <div className={cn("pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block group-focus-visible:block", edge)}>
                  <span className="font-semibold">{group.label}</span> · {format(amount)}
                  {group.sublabel && (
                    <>
                      <br />
                      <span className="text-muted-foreground">{group.sublabel}</span>
                    </>
                  )}
                  {granularity !== "performance" && group.count > 0 && (
                    <>
                      <br />
                      <span className="text-muted-foreground">
                        {group.count} apres. · média {formatAudience(group.avgAudience)} pessoas
                      </span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className={cn("mt-1.5 flex", dense ? "gap-px" : "gap-[2px]")} aria-hidden>
          {groups.map((group, index) => {
            const tick = period.tick(group, index, groups);
            return (
              <span key={group.key} className="relative h-4 min-w-0 flex-1 text-xs tabular-nums text-muted-foreground">
                {tick && <span className={cn("absolute top-0 whitespace-nowrap", dense ? "left-0" : "left-1/2 -translate-x-1/2")}>{tick}</span>}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function GroupTable({
  title,
  description,
  groups,
  firstColumn,
  showSublabel = false,
  detailed = false,
}: {
  title: string;
  description?: string;
  groups: Group[];
  firstColumn: string;
  showSublabel?: boolean;
  detailed?: boolean;
}) {
  const th = "px-3 py-2 text-right font-medium whitespace-nowrap";
  const td = "px-3 py-2 text-right tabular-nums whitespace-nowrap";

  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">{firstColumn}</th>
              {detailed && <th scope="col" className={th}>Início</th>}
              <th scope="col" className={th}>Apres.</th>
              <th scope="col" className={th}>Público</th>
              <th scope="col" className={th}>Média</th>
              {detailed && <th scope="col" className={th}>Bilheteria</th>}
              {detailed && <th scope="col" className={th}>Cachê</th>}
              <th scope="col" className={th}>Resultado</th>
              {detailed && <th scope="col" className={th}>Por apres.</th>}
              {detailed && <th scope="col" className={th}>R$/espect.</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {groups.map((group) => (
              <tr key={group.key} className="hover:bg-muted/30">
                <th scope="row" className="max-w-72 px-3 py-2 text-left font-medium text-foreground">
                  <span className="block truncate" title={group.label}>{group.label}</span>
                  {showSublabel && group.sublabel && (
                    <span className="block truncate text-xs font-normal text-muted-foreground">{group.sublabel}</span>
                  )}
                </th>
                {detailed && <td className={cn(td, "text-muted-foreground")}>{group.firstDate ? formatDateBR(group.firstDate) : "—"}</td>}
                <td className={td}>{group.count}</td>
                <td className={td}>{formatAudience(group.audience)}</td>
                <td className={cn(td, "text-muted-foreground")}>{formatAudience(group.avgAudience)}</td>
                {detailed && <td className={td}>{formatPrice(group.boxOffice)}</td>}
                {detailed && <td className={td}>{formatPrice(group.fees)}</td>}
                <td className={cn(td, "font-medium text-foreground")}>{formatPrice(group.result)}</td>
                {detailed && <td className={cn(td, "text-muted-foreground")}>{formatPrice(group.avgResult)}</td>}
                {detailed && <td className={cn(td, "text-muted-foreground")}>{formatPrice(group.perSpectator)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
