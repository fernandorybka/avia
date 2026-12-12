"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

export type Suggestion = {
  value: string;
  label: string;
  /** Marked as the one the field holds now. */
  current?: boolean;
};

type SuggestInputProps = ComponentProps<typeof Input> & {
  suggestions: Suggestion[];
  onPick: (value: string) => void;
  emptyText?: string;
};

/**
 * A text field that offers a list while it has the focus, like SearchSelect but still
 * a field you can type anything into. Focusing shows every option; typing filters them
 * (any word, any part, accents ignored); ↑/↓ move, Enter or a click picks, Tab picks
 * the highlighted one if something was typed, Esc closes.
 */
export function SuggestInput({
  suggestions,
  onPick,
  emptyText = "Nada encontrado.",
  onFocus,
  onBlur,
  onChange,
  onKeyDown,
  ...inputProps
}: SuggestInputProps) {
  const [open, setOpen] = useState(false);
  // What was typed since the list opened; null shows every option
  const [query, setQuery] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState(0);
  const visible = query ? suggestions.filter((s) => matchesSearch(s.label, query)) : suggestions;
  const listId = `${inputProps.id ?? "suggest"}-list`;

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${highlighted}`)?.scrollIntoView({ block: "nearest" });
  }, [open, highlighted, listId]);

  const openList = () => {
    setQuery(null);
    setHighlighted(Math.max(0, suggestions.findIndex((s) => s.current)));
    setOpen(true);
  };

  const pick = (suggestion: Suggestion) => {
    onPick(suggestion.value);
    setOpen(false);
    setQuery(null);
  };

  return (
    <Popover open={open && suggestions.length > 0} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          {...inputProps}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          onFocus={(event) => {
            openList();
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setOpen(false);
            onBlur?.(event);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlighted(0);
            setOpen(true);
            onChange?.(event);
          }}
          onKeyDown={(event) => {
            if (!open) {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                openList();
                return;
              }
              onKeyDown?.(event);
              return;
            }
            const current = visible[highlighted];
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setHighlighted((h) => Math.min(Math.max(h + step, 0), Math.max(visible.length - 1, 0)));
              return;
            }
            if (event.key === "Enter" && current && !event.nativeEvent.isComposing) {
              event.preventDefault();
              pick(current);
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
              return;
            }
            if (event.key === "Tab") {
              // Typed something: Tab takes the highlighted option, like SearchSelect
              if (query && current) pick(current);
              else setOpen(false);
            }
            onKeyDown?.(event);
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 max-h-72 overflow-y-auto p-1"
        // The field keeps the focus: the list only shows what can be picked
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (event.target instanceof Node && document.getElementById(inputProps.id ?? "")?.contains(event.target)) {
            event.preventDefault();
          }
        }}
      >
        <ul id={listId} role="listbox">
          {visible.length === 0 ? (
            <li className="px-2 py-1.5 text-sm text-muted-foreground">{emptyText}</li>
          ) : (
            visible.map((suggestion, index) => (
              <li
                key={suggestion.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === highlighted}
                // Picking with the mouse must not take the focus from the field
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(suggestion)}
                onMouseEnter={() => setHighlighted(index)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm",
                  index === highlighted && "bg-accent text-accent-foreground"
                )}
              >
                <Check className={cn("size-4 shrink-0", suggestion.current ? "opacity-100" : "opacity-0")} />
                <span>{suggestion.label}</span>
              </li>
            ))
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
