/**
 * What the generate-document form knows about each field, told from its wildcard
 * key: date fields come with today's date, CPF/CNPJ/CEP/telefone/valor are
 * formatted as typed, and some values get a non-blocking warning.
 *
 * To teach the form a new kind of field: add it to `FieldKind` (types.ts), add a rule
 * for its keys to `KIND_RULES` and describe it in `KIND_SPECS` (kinds.ts). A field
 * written from another (VALOR_EXTENSO) is a rule in `DERIVED_RULES` (derived.ts).
 * Neither the functions below nor the form need any change.
 */
import { applyMaskTo } from "./mask";
import { isProjectField, isRubricaField } from "./project";
import { fieldKind, KIND_SPECS } from "./kinds";
import { derivedFields, derivedSourceOf, derivedValue } from "./derived";
import type { Edit, FieldKind, InputProps, MaskResult } from "./types";

export type { Edit, FieldKind, InputProps, MaskResult } from "./types";
export { fieldKind } from "./kinds";
export { derivedFields, derivedValue, extensoOf, type DerivedField } from "./derived";
export { valorPorExtenso } from "./extenso";
export {
  hasRubricaFields,
  isProjectField,
  isRubricaCodeField,
  isRubricaField,
  projectFieldValues,
  rubricaFieldValues,
  type ProjectFill,
  type Rubrica,
} from "./project";
export { missingFields, nextMissing } from "./missing";

/** Date fields come filled with today and aren't saved with the person by default. */
export function isDateKind(kind: FieldKind): boolean {
  return KIND_SPECS[kind].today !== undefined;
}

/**
 * Whether the form's "Salvar" switch starts on: off for what changes from one document
 * to the next (dates, amounts and their written-out form) and for the project's data,
 * which belongs to the project rather than to the person.
 */
export function savedByDefault(fieldKey: string): boolean {
  // Filled from the project or a picked rubrica, so not kept with the person
  if (isProjectField(fieldKey) || isRubricaField(fieldKey)) return false;
  // A derived field (VALOR_EXTENSO) is saved like the field it is written from
  const source = derivedSourceOf(fieldKey);
  if (source) return savedByDefault(source);
  return KIND_SPECS[fieldKind(fieldKey)].savedByDefault ?? true;
}

/** Today's value for a date field; null for any other kind. */
export function todayValue(kind: FieldKind, today: Date): string | null {
  return KIND_SPECS[kind].today?.(today) ?? null;
}

/** True when the field is formatted while typed, so the form must route its input through `applyMask`. */
export function hasMask(kind: FieldKind): boolean {
  return KIND_SPECS[kind].mask !== undefined;
}

/**
 * The field's value formatted as typed, with the caret kept by the edited character.
 * `edit` is what the browser's InputEvent says the person did (typed, pasted, deleted).
 */
export function applyMask(kind: FieldKind, value: string, caret: number, edit?: Edit): MaskResult {
  const mask = KIND_SPECS[kind].mask;
  return mask ? applyMaskTo(mask, value, caret, edit) : { value, caret };
}

/** Attributes for the field's input, e.g. `inputMode` for the right keyboard on phones. */
export function inputProps(kind: FieldKind): InputProps {
  return KIND_SPECS[kind].input ?? {};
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
 * everything else as given, formatted when it fits its kind, and derived fields
 * (an amount written out) rewritten from the field they follow.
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
  for (const { key, from } of derivedFields(fieldKeys)) {
    result[key] = derivedValue(key, result[from]) ?? result[key];
  }
  return result;
}
