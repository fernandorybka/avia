"use client";

import { useState } from "react";
import { formatCompactNumber, formatCompactPrice, periodAverage, recordIndex } from "@/lib/bordero-analysis";
import {
  formatAudience,
  formatDateBR,
  groupByYear,
  groupPerformances,
  totalsOf,
  type BorderoPerformance,
  type Group,
} from "@/lib/bordero";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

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
    yearOf: (group: Group) => group.key,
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
    yearOf: (group: Group) => group.key.slice(0, 4),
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
    yearOf: (group: Group) => group.label.slice(-4),
  },
} as const;

type Granularity = keyof typeof GRANULARITIES;

const METRICS = {
  audience: {
    label: "Público",
    value: (g: Group) => g.audience,
    format: (v: number) => `${formatAudience(v)} pessoas`,
    compact: formatCompactNumber,
  },
  result: { label: "Resultado", value: (g: Group) => g.result, format: (v: number) => formatPrice(v), compact: formatCompactPrice },
  count: {
    label: "Apresentações",
    value: (g: Group) => g.count,
    format: (v: number) => `${v} ${v === 1 ? "apresentação" : "apresentações"}`,
    compact: formatCompactNumber,
  },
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

/**
 * One series, one hue, plus a dashed average line and the record bar in purple.
 * `performances` comes with every cut applied except the year, so the chosen year stands out among the others.
 */
export function TimeChart({
  performances,
  selectedYear,
  onSelectYear,
}: {
  performances: BorderoPerformance[];
  selectedYear: string | null;
  onSelectYear: (year: string) => void;
}) {
  const [metric, setMetric] = useState<Metric>("audience");
  const [granularity, setGranularity] = useState<Granularity>("year");
  const { value, format, label, compact } = METRICS[metric];
  const period = GRANULARITIES[granularity];
  const groups = period.groups(performances);
  const values = groups.map(value);
  const max = Math.max(...values.map((amount) => Math.max(amount, 0)), 1);
  const dense = groups.length > 40;
  const record = recordIndex(values);
  const average = periodAverage(values, groups.map((group) => group.count));
  const clickable = granularity !== "performance";
  const chartLabel = `${label} por ${period.label.toLowerCase()}`;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold text-foreground">{chartLabel}</h2>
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
        <div className="relative">
          <div
            className={cn("flex h-52 items-end border-b border-border", dense ? "gap-px" : "gap-[2px]")}
            role={clickable ? "group" : "list"}
            aria-label={chartLabel}
          >
            {groups.map((group, index) => {
              const amount = values[index];
              const height = (Math.max(amount, 0) / max) * 100;
              const year = period.yearOf(group);
              const isRecord = index === record;
              const isSelected = selectedYear === year;
              const showValue = group.count > 0 && (granularity === "year" || isRecord);
              const edge = index < groups.length * 0.15 ? "left-0" : index > groups.length * 0.85 ? "right-0" : "left-1/2 -translate-x-1/2";
              const select = () => onSelectYear(year);
              return (
                <div
                  key={group.key}
                  role={clickable ? "button" : "listitem"}
                  tabIndex={0}
                  aria-pressed={clickable ? isSelected : undefined}
                  aria-label={`${group.label}: ${format(amount)}${isRecord ? " (recorde)" : ""}`}
                  onClick={clickable ? select : undefined}
                  onKeyDown={
                    clickable
                      ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            select();
                          }
                        }
                      : undefined
                  }
                  className={cn(
                    "group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none",
                    clickable && "cursor-pointer",
                    selectedYear && !isSelected && "opacity-25"
                  )}
                >
                  {showValue && (
                    <span
                      className={cn(
                        "pointer-events-none absolute mb-0.5 whitespace-nowrap text-[11px] tabular-nums",
                        // Wide year bars fit their label; thin bars near an edge would clip it
                        granularity === "year" ? "left-1/2 -translate-x-1/2" : edge,
                        isRecord ? "font-bold text-record" : isSelected && granularity === "year" ? "font-bold text-foreground" : "text-muted-foreground"
                      )}
                      style={{ bottom: `${height}%` }}
                    >
                      {isRecord && "★ "}
                      {compact(amount)}
                    </span>
                  )}
                  <div
                    className={cn(
                      "w-full max-w-14 transition-colors",
                      isRecord ? "bg-record" : "bg-primary/80 group-hover:bg-primary group-focus-visible:bg-primary",
                      isSelected && "ring-2 ring-foreground ring-offset-1 ring-offset-card",
                      dense ? "rounded-t-[2px]" : "rounded-t-[4px]"
                    )}
                    style={{ height: `${height}%`, minHeight: amount > 0 ? 2 : 0 }}
                  />
                  <div
                    className={cn(
                      "pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block group-focus-visible:block",
                      edge
                    )}
                  >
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
          {average !== null && average > 0 && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground/35"
              style={{ bottom: `${(average / max) * 100}%` }}
            >
              <span className="absolute right-0 -translate-y-full bg-card px-1 text-[11px] tabular-nums text-muted-foreground">
                média {compact(average)}
              </span>
            </div>
          )}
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
