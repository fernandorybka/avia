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
  totalsOf,
  type BorderoPerformance,
  type BorderoShow,
  type Group,
} from "@/lib/bordero";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ShowFilter } from "./ShowFilter";
import { TimeChart } from "./analysis/TimeChart";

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

      <TimeChart performances={visible} selectedYear={null} onSelectYear={() => {}} />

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
