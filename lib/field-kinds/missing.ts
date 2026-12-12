/** Which fields still need a value, and where to go next to fill them. */

type Values = Record<string, string | undefined>;

const isEmpty = (value: string | undefined) => !value?.trim();

/** The empty fields, in the form's order. */
export function missingFields(fieldKeys: string[], values: Values): string[] {
  return fieldKeys.filter((key) => isEmpty(values[key]));
}

/**
 * The next empty field after `after`, going around to the top, never `after` itself;
 * without `after`, the first empty field. Null when no other field is empty.
 */
export function nextMissing(fieldKeys: string[], values: Values, after?: string): string | null {
  const start = after === undefined ? 0 : fieldKeys.indexOf(after) + 1;
  for (let i = 0; i < fieldKeys.length; i++) {
    const key = fieldKeys[(start + i) % fieldKeys.length];
    if (key !== after && isEmpty(values[key])) return key;
  }
  return null;
}
