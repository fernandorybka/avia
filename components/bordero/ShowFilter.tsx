"use client";

import type { BorderoShow } from "@/lib/bordero";
import { cn } from "@/lib/utils";

/** "Todos" plus one chip per show that has performances. */
export function ShowFilter({
  shows,
  value,
  onChange,
}: {
  shows: BorderoShow[];
  value: string | null;
  onChange: (showId: string | null) => void;
}) {
  const options = [{ id: null, name: "Todos" }, ...shows.filter((show) => show.performances > 0)];

  return (
    <div role="radiogroup" aria-label="Espetáculo" className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id ?? "all"}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.id)}
            className={cn(
              "cursor-pointer rounded-full border px-3 py-1 text-sm font-medium transition-colors",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
            )}
          >
            {option.name}
          </button>
        );
      })}
    </div>
  );
}
