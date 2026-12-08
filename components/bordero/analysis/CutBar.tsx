"use client";

import { Download, X } from "lucide-react";
import { CUT_KEYS, CUT_LABELS, type CutKey, type Cuts } from "@/lib/bordero-analysis";

/** Sticky row with the page-wide cuts ("recorte") and the Markdown export of what they select. */
export function CutBar({
  cuts,
  labels,
  onRemove,
  onClear,
  onExport,
}: {
  cuts: Cuts;
  labels: Partial<Record<CutKey, string>>;
  onRemove: (key: CutKey) => void;
  onClear: () => void;
  onExport: () => void;
}) {
  const active = CUT_KEYS.filter((key) => cuts[key] !== undefined);

  return (
    <div className="sticky top-16 z-10 -mx-1 !mt-2 flex min-h-12 flex-wrap items-center gap-2 border-b bg-background/90 px-1 py-2 backdrop-blur">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Recorte</span>
      {active.length === 0 ? (
        <span className="text-sm text-muted-foreground">clique numa barra ou numa linha para recortar</span>
      ) : (
        <>
          {active.map((key) => {
            const label = labels[key] ?? cuts[key];
            return (
              <span
                key={key}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary/15 py-0.5 pr-1 pl-2.5 text-sm"
              >
                <span className="text-muted-foreground">{CUT_LABELS[key]}</span>
                <span className="max-w-48 truncate font-medium text-foreground" title={label}>
                  {label}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(key)}
                  aria-label={`Tirar recorte ${CUT_LABELS[key]} ${label}`}
                  className="grid size-5 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            );
          })}
          <button
            type="button"
            onClick={onClear}
            className="cursor-pointer text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            limpar
          </button>
        </>
      )}
      <button
        type="button"
        onClick={onExport}
        className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <Download className="size-3.5" aria-hidden />
        Exportar recorte (.md)
      </button>
    </div>
  );
}
