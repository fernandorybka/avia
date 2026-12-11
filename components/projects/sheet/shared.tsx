"use client";

import { createContext, useCallback, useContext, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronDown } from "lucide-react";
import { COLLAPSED_SECTIONS_COOKIE, serializeCollapsedSections, type SheetSectionKey } from "@/lib/project-sheet-sections";
import { cn } from "@/lib/utils";

export type SaveResult = { ok: boolean; error?: string };

type CollapseContextValue = { collapsed: SheetSectionKey[]; toggle: (section: SheetSectionKey) => void };

const CollapseContext = createContext<CollapseContextValue>({ collapsed: [], toggle: () => {} });

/** Holds which blocks are closed and saves it in a cookie, read by the server on the next visit (no flash). */
export function SheetCollapseProvider({ initial, children }: { initial: SheetSectionKey[]; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(initial);

  const toggle = useCallback((section: SheetSectionKey) => {
    setCollapsed((current) => {
      const next = current.includes(section) ? current.filter((key) => key !== section) : [...current, section];
      document.cookie = `${COLLAPSED_SECTIONS_COOKIE}=${serializeCollapsedSections(next)}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  const value = useMemo(() => ({ collapsed, toggle }), [collapsed, toggle]);
  return <CollapseContext.Provider value={value}>{children}</CollapseContext.Provider>;
}

export function SheetSection({
  section,
  title,
  description,
  children,
  className,
}: {
  section: SheetSectionKey;
  title: React.ReactNode;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { collapsed, toggle } = useContext(CollapseContext);
  const open = !collapsed.includes(section);
  const bodyId = useId();

  return (
    <section className={cn("rounded-2xl border bg-card shadow-sm", className)}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => toggle(section)}
          className="group flex w-full items-start gap-2 rounded-2xl p-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5"
        >
          <span className="min-w-0 flex-1 space-y-1">
            <span className="block text-base font-semibold text-foreground">{title}</span>
            {open && description && <span className="block text-sm font-normal text-muted-foreground">{description}</span>}
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "mt-0.5 size-5 shrink-0 text-muted-foreground transition-transform group-hover:text-foreground",
              !open && "-rotate-90"
            )}
          />
        </button>
      </h2>
      {/* Hidden, not unmounted: a half-filled form survives closing the block */}
      <div id={bodyId} hidden={!open} className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5">
        {children}
      </div>
    </section>
  );
}

/** Looks like an input at rest, so empty fields read as "fill me in"; for EditableCell. */
export const FIELD_INPUT = "w-full border-input bg-transparent px-2.5 py-1.5 text-sm placeholder:text-muted-foreground dark:bg-input/30";

/** A date that saves on blur or Enter; an emptied field saves as "" (clear). Reverts if the save fails. */
export function DateField({
  value,
  onSave,
  className,
  ...props
}: {
  value: string | null;
  onSave: (next: string) => Promise<SaveResult>;
} & Omit<React.ComponentProps<"input">, "value" | "defaultValue" | "onBlur" | "type">) {
  return <DateFieldInner key={value ?? ""} value={value ?? ""} onSave={onSave} className={className} {...props} />;
}

function DateFieldInner({
  value,
  onSave,
  className,
  ...props
}: {
  value: string;
  onSave: (next: string) => Promise<SaveResult>;
} & Omit<React.ComponentProps<"input">, "value" | "defaultValue" | "onBlur" | "type">) {
  const [saving, setSaving] = useState(false);

  return (
    <input
      type="date"
      defaultValue={value}
      disabled={saving}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      onBlur={async (event) => {
        const input = event.currentTarget;
        // A half-typed date reads as "": keep the saved one instead of clearing it
        if (input.value === value || (input.value === "" && !input.validity.valid)) {
          input.value = value;
          return;
        }
        setSaving(true);
        const result = await onSave(input.value);
        setSaving(false);
        if (!result.ok) {
          toast.error(result.error ?? "Não foi possível salvar.");
          input.value = value;
        }
      }}
      className={cn(
        "h-9 rounded-md border border-input bg-transparent px-2.5 text-sm outline-none transition-colors",
        "focus:border-ring focus:ring-3 focus:ring-ring/30 disabled:opacity-60 dark:bg-input/30",
        className
      )}
      {...props}
    />
  );
}

/** Runs an action and shows its error, if any. Returns whether it worked. */
export async function runWithToast(action: () => Promise<SaveResult>, fallback = "Não foi possível salvar."): Promise<boolean> {
  const result = await action().catch(() => null);
  if (!result?.ok) {
    toast.error(result?.error ?? fallback);
    return false;
  }
  return true;
}

/**
 * Like EditableCell, but the text wraps and the box grows with it: for sentences that don't
 * fit one line. Saves on blur or Enter (one paragraph, no line breaks); Esc reverts.
 */
export function EditableText({
  value,
  onSave,
  className,
  ...props
}: {
  value: string;
  onSave: (next: string) => Promise<SaveResult>;
} & Omit<React.ComponentProps<"textarea">, "value" | "defaultValue" | "onBlur">) {
  return <EditableTextInner key={value} value={value} onSave={onSave} className={className} {...props} />;
}

function EditableTextInner({
  value,
  onSave,
  className,
  ...props
}: {
  value: string;
  onSave: (next: string) => Promise<SaveResult>;
} & Omit<React.ComponentProps<"textarea">, "value" | "defaultValue" | "onBlur">) {
  const [saving, setSaving] = useState(false);

  return (
    <textarea
      defaultValue={value}
      disabled={saving}
      rows={1}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.currentTarget.blur();
        }
        if (event.key === "Escape") {
          event.currentTarget.value = value;
          event.currentTarget.blur();
        }
      }}
      onBlur={async (event) => {
        const textarea = event.currentTarget;
        const next = textarea.value.replace(/\s*\r?\n\s*/g, " ").trim();
        if (next === value) {
          textarea.value = value;
          return;
        }
        setSaving(true);
        const result = await onSave(next);
        setSaving(false);
        if (!result.ok) {
          toast.error(result.error ?? "Não foi possível salvar.");
          textarea.value = value;
        }
      }}
      className={cn(
        "field-sizing-content min-w-0 resize-none rounded-md border border-transparent bg-transparent px-2 py-1 outline-none transition-colors",
        "hover:border-border focus:border-ring focus:bg-background focus:ring-3 focus:ring-ring/30 disabled:opacity-60",
        className
      )}
      {...props}
    />
  );
}
