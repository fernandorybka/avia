"use client";

import { useEffect, useId, useState, type ComponentProps } from "react";
import { Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { matchesSearch, normalizeSearchText } from "@/lib/search";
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

/** The options matching what was typed, those starting with it first ("3" before "13"). */
function filterSuggestions(suggestions: Suggestion[], query: string | null): Suggestion[] {
  if (!query) return suggestions;
  const start = normalizeSearchText(query);
  const matching = suggestions.filter((s) => matchesSearch(s.label, query));
  const startsWith = (s: Suggestion) => normalizeSearchText(s.label).startsWith(start);
  return [...matching.filter(startsWith), ...matching.filter((s) => !startsWith(s))];
}

/**
 * A text field that offers a list while it has the focus, like SearchSelect but still
 * a field you can type anything into. Focusing shows every option, none highlighted, so
 * Enter and Tab behave as in any field; typing filters them (any word, any part, accents
 * ignored) and highlights the best match. ↑/↓ move, Enter or a click picks, Tab picks
 * the highlighted one if something was typed, Esc closes, a click on the field reopens.
 */
export function SuggestInput({
  suggestions,
  onPick,
  emptyText = "Nada encontrado.",
  onFocus,
  onBlur,
  onChange,
  onKeyDown,
  onClick,
  id,
  ...inputProps
}: SuggestInputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-list`;
  const [open, setOpen] = useState(false);
  // What was typed since the list opened; null shows every option
  const [query, setQuery] = useState<string | null>(null);
  // -1: none, so Enter is left to the form
  const [highlighted, setHighlighted] = useState(-1);
  const visible = filterSuggestions(suggestions, query);
  const shown = open && suggestions.length > 0;
  const optionId = (index: number) => `${listId}-${index}`;
  const currentIndex = visible.findIndex((s) => s.current);

  useEffect(() => {
    if (!shown) return;
    const index = highlighted >= 0 ? highlighted : currentIndex;
    if (index >= 0) document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: "nearest" });
  }, [shown, highlighted, currentIndex, listId]);

  const openList = () => {
    setQuery(null);
    setHighlighted(-1);
    setOpen(true);
  };

  const pick = (suggestion: Suggestion) => {
    onPick(suggestion.value);
    setOpen(false);
    setQuery(null);
    setHighlighted(-1);
  };

  return (
    <Popover open={shown} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          {...inputProps}
          id={inputId}
          role="combobox"
          aria-expanded={shown}
          aria-controls={shown ? listId : undefined}
          aria-activedescendant={shown && highlighted >= 0 ? optionId(highlighted) : undefined}
          aria-autocomplete="list"
          onFocus={(event) => {
            openList();
            onFocus?.(event);
          }}
          onClick={(event) => {
            if (!open) openList();
            onClick?.(event);
          }}
          onBlur={(event) => {
            setOpen(false);
            onBlur?.(event);
          }}
          onChange={(event) => {
            // The field may reformat what was typed: filter on what it shows
            onChange?.(event);
            const typed = event.target.value;
            setQuery(typed);
            setHighlighted(typed ? 0 : -1);
            setOpen(true);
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
            const current = highlighted >= 0 ? visible[highlighted] : undefined;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (visible.length === 0) return;
              // From none, start at the option the field holds, else at an end
              if (highlighted < 0) {
                setHighlighted(currentIndex >= 0 ? currentIndex : event.key === "ArrowDown" ? 0 : visible.length - 1);
                return;
              }
              const step = event.key === "ArrowDown" ? 1 : -1;
              setHighlighted(Math.min(Math.max(highlighted + step, 0), visible.length - 1));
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
        // The field keeps the focus: the list only shows what can be picked, and
        // pressing on it (an option, the scrollbar) must not blur the field
        onMouseDown={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (event.target instanceof Node && document.getElementById(inputId)?.contains(event.target)) {
            event.preventDefault();
          }
        }}
      >
        {visible.length === 0 ? (
          <p className="px-2 py-1.5 text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul id={listId} role="listbox">
            {visible.map((suggestion, index) => (
              <li
                key={suggestion.value}
                id={optionId(index)}
                role="option"
                aria-selected={index === highlighted}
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
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
