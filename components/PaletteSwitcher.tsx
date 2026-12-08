"use client";

// Alternative color palettes (app/palettes/*.css), shown to holders of the appearance:palettes permission.
// The choice is stored in localStorage and applied as <html data-palette="..."> before first paint.

import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";

export const PALETTE_STORAGE_KEY = "avia-palette";

/** Swatches: primary, accent, logo (light theme). */
const PALETTES: { id: string; label: string; swatch: string[] }[] = [
  { id: "", label: "Original", swatch: ["#f5a524", "#5b5bf0", "#ff3939"] },
  { id: "oceano", label: "Oceano", swatch: ["#0e7c86", "#f4a259", "#ff6b4a"] },
  { id: "terracota", label: "Terracota", swatch: ["#c2562f", "#6b7f3a", "#c2562f"] },
  { id: "ameixa", label: "Ameixa", swatch: ["#7b2d8e", "#e85d8a", "#e85d8a"] },
  { id: "floresta", label: "Floresta", swatch: ["#2f6b3f", "#d9a441", "#e2412f"] },
  { id: "indigo", label: "Índigo & Coral", swatch: ["#4338ca", "#ff6f61", "#ff6f61"] },
  { id: "cafe", label: "Café", swatch: ["#6f4e37", "#c8963e", "#b5452f"] },
  { id: "lima", label: "Lima", swatch: ["#0a0a0a", "#d4ff3a", "#0a0a0a"] },
  { id: "chiclete", label: "Chiclete", swatch: ["#e11d74", "#2ec4a5", "#e11d74"] },
  { id: "ardosia", label: "Ardósia", swatch: ["#2563eb", "#0ea5e9", "#ff3939"] },
  { id: "por-do-sol", label: "Pôr do Sol", swatch: ["#f2542d", "#b5179e", "#b5179e"] },
];

/** Inline script for <head>: applies the stored palette before first paint. */
export const paletteInitScript = `try{var p=localStorage.getItem("${PALETTE_STORAGE_KEY}");if(p)document.documentElement.dataset.palette=p}catch(e){}`;

function applyPalette(id: string) {
  if (id) {
    document.documentElement.dataset.palette = id;
    localStorage.setItem(PALETTE_STORAGE_KEY, id);
  } else {
    delete document.documentElement.dataset.palette;
    localStorage.removeItem(PALETTE_STORAGE_KEY);
  }
}

export function PaletteSwitcher() {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [current, setCurrent] = useState("");

  useEffect(() => {
    // Sync with the attribute set by the init script (external DOM state).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrent(document.documentElement.dataset.palette ?? "");

    const close = (event: Event) => {
      const details = detailsRef.current;
      if (!details?.open) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !details.contains(event.target as Node)) {
        details.open = false;
      }
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", close);
    };
  }, []);

  const select = (id: string) => {
    applyPalette(id);
    setCurrent(id);
  };

  return (
    <details ref={detailsRef} className="relative">
      <summary
        className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary [&::-webkit-details-marker]:hidden"
        title="Paleta de cores"
        aria-label="Paleta de cores"
      >
        <Palette className="h-4 w-4" />
      </summary>
      <div className="absolute right-0 mt-2 w-60 rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
        <p className="px-3 pb-1 pt-2 text-xs font-medium text-muted-foreground">Paleta de cores</p>
        {PALETTES.map((p) => (
          <button
            key={p.id || "original"}
            type="button"
            onClick={() => select(p.id)}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-primary/10 hover:text-primary"
          >
            <span className="flex -space-x-1">
              {p.swatch.map((c, i) => (
                <span key={i} className="h-4 w-4 rounded-full border border-background" style={{ backgroundColor: c }} />
              ))}
            </span>
            <span className="flex-1">{p.label}</span>
            {current === p.id && <Check className="h-4 w-4 text-primary" />}
          </button>
        ))}
      </div>
    </details>
  );
}
