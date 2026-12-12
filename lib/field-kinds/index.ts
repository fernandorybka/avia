/**
 * What the generate-document form knows about each field, told from its wildcard
 * key: date fields come with today's date, CPF/CNPJ/CEP/telefone/valor are
 * formatted as typed, and some values get a non-blocking warning.
 *
 * To teach the form a new kind of field: add it to `FieldKind` (types.ts), map its
 * keys in `fieldKind` and describe it in `KIND_SPECS` (kinds.ts). The functions
 * below need no change.
 */
import { applyMaskTo } from "./mask";
import { fieldKind, KIND_SPECS } from "./kinds";
import type { Deleting, FieldKind, MaskResult } from "./types";

export type { Deleting, FieldKind, MaskResult } from "./types";
export { fieldKind } from "./kinds";

/** Date fields come filled with today and aren't saved with the person by default. */
export function isDateKind(kind: FieldKind): boolean {
  return KIND_SPECS[kind].today !== undefined;
}

/** Today's value for a date field; null for any other kind. */
export function todayValue(kind: FieldKind, today: Date): string | null {
  return KIND_SPECS[kind].today?.(today) ?? null;
}

/** True when the field is formatted while typed, so the form must route its input through `applyMask`. */
export function hasMask(kind: FieldKind): boolean {
  return KIND_SPECS[kind].mask !== undefined;
}

/** The field's value formatted as typed, with the caret kept by the edited character. */
export function applyMask(kind: FieldKind, value: string, caret: number, deleting?: Deleting): MaskResult {
  const mask = KIND_SPECS[kind].mask;
  return mask ? applyMaskTo(mask, value, caret, deleting) : { value, caret };
}

/** The value completed when the field loses focus; unchanged for most kinds. */
export function completeOnBlur(kind: FieldKind, value: string): string {
  return KIND_SPECS[kind].completeOnBlur?.(value) ?? value;
}

/** A value saved earlier, formatted if it fits the kind completely; otherwise as saved. */
export function formatLoaded(kind: FieldKind, value: string): string {
  return KIND_SPECS[kind].formatLoaded?.(value) ?? value;
}

/** A warning to show under the field, or null. Never blocks generating. */
export function fieldWarning(kind: FieldKind, value: string): string | null {
  if (!value) return null;
  return KIND_SPECS[kind].warning?.(value) ?? null;
}

/**
 * The form's values for these fields: every key present, date fields set to today,
 * everything else as given, formatted when it fits its kind.
 */
export function withFieldDefaults(
  fieldKeys: string[],
  values: Record<string, string>,
  today: Date,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of fieldKeys) {
    const kind = fieldKind(key);
    result[key] = todayValue(kind, today) ?? formatLoaded(kind, values[key] ?? "");
  }
  return result;
}
