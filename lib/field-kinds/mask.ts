import type { Deleting, Mask, MaskResult } from "./types";

/**
 * Applies a mask to what is in the field, keeping the caret beside the character
 * that was just typed or deleted.
 *
 * The caret is kept by counting significant characters: if it sat after the 4th
 * digit of what was typed, it goes after the 4th digit of the formatted value.
 *
 * Deleting a separator the mask put there ("-" in a CPF) would only bring it back,
 * leaving the person stuck; so when that is all a deletion did, the significant
 * character beside it goes instead, the way people expect.
 */
export function applyMaskTo(mask: Mask, value: string, caret: number, deleting?: Deleting): MaskResult {
  let raw = value;
  let rawCaret = clamp(caret, 0, raw.length);

  if (deleting && onlyRemovedSeparator(mask.format(raw), raw, rawCaret)) {
    const index = deleting === "backward" ? lastSignificantBefore(mask, raw, rawCaret) : firstSignificantFrom(mask, raw, rawCaret);
    if (index !== -1) {
      raw = raw.slice(0, index) + raw.slice(index + 1);
      if (deleting === "backward") rawCaret = index;
    }
  }

  const formatted = mask.format(raw);
  const significantBefore = countSignificant(mask, raw.slice(0, rawCaret));
  return { value: formatted, caret: positionAfterSignificant(mask, formatted, significantBefore) };
}

/** True when `formatted` is `raw` with one separator put back exactly at the caret. */
function onlyRemovedSeparator(formatted: string, raw: string, caret: number): boolean {
  return (
    formatted.length === raw.length + 1 &&
    formatted.slice(0, caret) === raw.slice(0, caret) &&
    formatted.slice(caret + 1) === raw.slice(caret)
  );
}

function countSignificant(mask: Mask, text: string): number {
  let count = 0;
  for (const char of text) if (mask.isSignificant(char)) count++;
  return count;
}

function lastSignificantBefore(mask: Mask, text: string, caret: number): number {
  for (let i = caret - 1; i >= 0; i--) if (mask.isSignificant(text[i])) return i;
  return -1;
}

function firstSignificantFrom(mask: Mask, text: string, caret: number): number {
  for (let i = caret; i < text.length; i++) if (mask.isSignificant(text[i])) return i;
  return -1;
}

/** The position right after the `count`-th significant character, or the end if there are fewer. */
function positionAfterSignificant(mask: Mask, text: string, count: number): number {
  if (count === 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (mask.isSignificant(text[i]) && ++seen === count) return i + 1;
  }
  return text.length;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

/**
 * A mask from a pattern where "#" is a slot for one significant character and
 * anything else is a separator: "###.###.###-##". Separators appear only once the
 * slot after them is filled, so a half-typed value never ends in a dangling dot.
 * Characters past the last slot are dropped.
 */
export function patternMask(options: {
  /** The pattern to use for these significant characters (telefone has two). */
  pattern: (significant: string) => string;
  isSignificant: (char: string) => boolean;
  /** Applied to each character before it is checked, e.g. uppercase for CNPJ. */
  normalize?: (char: string) => string;
}): Mask & { significantOf: (raw: string) => string } {
  const normalize = options.normalize ?? ((char: string) => char);

  const significantOf = (raw: string) =>
    Array.from(raw)
      .map(normalize)
      .filter(options.isSignificant)
      .join("");

  const format = (raw: string) => {
    const significant = significantOf(raw);
    const pattern = options.pattern(significant);
    let out = "";
    let next = 0;
    let pending = "";
    for (const slot of pattern) {
      if (next >= significant.length) break;
      if (slot === "#") {
        out += pending + significant[next++];
        pending = "";
      } else {
        pending += slot;
      }
    }
    return out;
  };

  return {
    // Lowercase letters count too: they are uppercased when formatted
    isSignificant: (char) => options.isSignificant(normalize(char)),
    format,
    significantOf,
  };
}
