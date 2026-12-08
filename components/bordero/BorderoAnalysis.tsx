"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CUT_KEYS,
  CUT_LABELS,
  DIMENSIONS,
  DIMENSION_KEYS,
  analysisStateToQuery,
  applyCuts,
  defaultSort,
  parseAnalysisState,
  toggleCut,
  withShow,
  type AnalysisState,
  type CutKey,
} from "@/lib/bordero-analysis";
import { formatAudience, performancesToMarkdown, totalsOf, type BorderoPerformance, type BorderoShow } from "@/lib/bordero";
import { downloadText } from "@/lib/download";
import { formatPrice } from "@/lib/money";
import { ShowFilter } from "./ShowFilter";
import { Breakdown } from "./analysis/Breakdown";
import { CutBar } from "./analysis/CutBar";
import { TimeChart } from "./analysis/TimeChart";

function compactPrice(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

// The whole screen state (show, cuts, tab, sort) lives in the URL, so a view can be reloaded or bookmarked
export function BorderoAnalysis({ shows, performances }: { shows: BorderoShow[]; performances: BorderoPerformance[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const state = parseAnalysisState(new URLSearchParams(searchParams), new Set(shows.map((show) => show.id)));
  const { showId, cuts, tab, sort } = state;

  if (performances.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Ainda não há apresentações para analisar.</p>;
  }

  const update = (next: AnalysisState) => {
    const query = analysisStateToQuery(next);
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const ofShow = applyCuts(performances, showId, {});
  const visible = applyCuts(performances, showId, cuts);
  const forChart = applyCuts(performances, showId, cuts, "year");
  const totals = totalsOf(visible);
  const firstYear = totals.firstDate?.slice(0, 4);
  const lastYear = totals.lastDate?.slice(0, 4);

  // Chip text: the group's label as the table shows it; a value that matches nothing (stale URL) shows as is
  const labels: Partial<Record<CutKey, string>> = { year: cuts.year };
  for (const key of CUT_KEYS) {
    const value = cuts[key];
    if (key === "year" || value === undefined) continue;
    labels[key] = DIMENSIONS[key].group(ofShow).find((group) => group.key === value)?.label;
  }

  const tabs = DIMENSION_KEYS.filter((key) => !(showId && key === "show"));
  const showName = shows.find((show) => show.id === showId)?.name;

  const exportCut = () => {
    const parts = [
      showName && `Espetáculo: ${showName}`,
      ...CUT_KEYS.filter((key) => cuts[key] !== undefined).map((key) => `${CUT_LABELS[key]}: ${labels[key] ?? cuts[key]}`),
    ].filter(Boolean);
    const today = new Date();
    const subtitle = `Gerado em ${today.toLocaleDateString("pt-BR")}. ${parts.length ? `Recorte: ${parts.join(" · ")}` : "Todas as apresentações"}.`;
    const markdown = performancesToMarkdown(visible, { values: true, byYear: true, title: "Borderô · Análise", subtitle });
    downloadText(markdown, "text/markdown", `bordero-analise-${today.toISOString().slice(0, 10)}.md`);
  };

  return (
    <div className="space-y-8">
      <ShowFilter shows={shows} value={showId} onChange={(id) => update(withShow(state, id))} />
      {/* A direct child of the page column, so it stays stuck while the whole analysis scrolls */}
      <CutBar
        cuts={cuts}
        labels={labels}
        onRemove={(key) => update({ ...state, cuts: toggleCut(cuts, key, cuts[key]!) })}
        onClear={() => update({ ...state, cuts: {} })}
        onExport={exportCut}
      />

      <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatTile
          label="Apresentações"
          value={String(totals.count)}
          note={!firstYear ? undefined : firstYear === lastYear ? firstYear : `${firstYear}–${lastYear}`}
        />
        <StatTile label="Público" value={formatAudience(totals.audience)} note={`média de ${formatAudience(totals.avgAudience)} por apresentação`} />
        <StatTile label="Bilheteria" value={compactPrice(totals.boxOffice)} note={`${formatPrice(totals.perSpectator)} por espectador`} />
        <StatTile label="Cachês" value={compactPrice(totals.fees)} />
        <StatTile label="Espaço e gastos" value={compactPrice(totals.venueShare + totals.expenses)} note="descontados do resultado" />
        <StatTile label="Resultado" value={compactPrice(totals.result)} note={`média de ${formatPrice(totals.avgResult)} por apresentação`} />
      </section>

      <TimeChart
        performances={forChart}
        selectedYear={cuts.year ?? null}
        onSelectYear={(year) => update({ ...state, cuts: toggleCut(cuts, "year", year) })}
      />

      <Breakdown
        performances={visible}
        tabs={tabs}
        tab={tab}
        sort={sort}
        selectedKey={tab === "show" ? showId : (cuts[tab] ?? null)}
        onTabChange={(next) => update({ ...state, tab: next, sort: defaultSort(next) })}
        onSortChange={(next) => update({ ...state, sort: next })}
        onSelect={(key) => update(tab === "show" ? withShow(state, key) : { ...state, cuts: toggleCut(cuts, tab, key) })}
        onClearCuts={() => update({ ...state, cuts: {} })}
      />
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
