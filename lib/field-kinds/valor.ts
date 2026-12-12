import { centsToInput, parseAmountToCents } from "@/lib/money";
import type { Edit, Mask } from "./types";

/**
 * Amounts as Brazilian documents write them: "1.234,56". Dots for thousands are put
 * in while typing; the comma for the cents is typed by the person (a typed "." counts
 * as the comma, since the dots are ours to place).
 */
export const valorMask: Mask = {
  isSignificant: (char) => /[\d,]/.test(char),
  format: formatValor,
  accepts: isAmountText,
  prepare: prepareValor,
  caretFrom: "right",
};

/** Only digits, dots, commas, spaces and "R$": "a combinar" is text, not an amount. */
function isAmountText(value: string): boolean {
  return /^[\d.,\s]*$/.test(value.replace(/R\$/gi, ""));
}

function prepareValor(raw: string, caret: number, edit: Edit): { raw: string; caret: number } {
  if (edit.inputType === "insertFromPaste") {
    const cents = parsePastedAmount(raw);
    if (cents !== null) {
      const pasted = centsToInput(cents);
      return { raw: pasted, caret: pasted.length };
    }
  }
  if (edit.inputType === "insertText" && edit.data === "." && raw[caret - 1] === ".") {
    const before = raw.slice(0, caret - 1);
    const after = raw.slice(caret);
    // The first one becomes the comma; one more is dropped
    const decimal = (before + after).includes(",") ? "" : ",";
    return { raw: before + decimal + after, caret: caret - 1 + decimal.length };
  }
  return { raw, caret };
}

/**
 * An amount pasted from anywhere: "R$ 1.500,00", "1,500.50", "1500.5", "0.50".
 * A dot followed by one or two digits at the end is the decimal mark; otherwise
 * Brazilian rules apply (lib/money.ts).
 */
function parsePastedAmount(raw: string): number | null {
  const text = raw.replace(/R\$/gi, "").replace(/\s/g, "");
  if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(text) || /^\d+\.\d{1,2}$/.test(text)) {
    return parseAmountToCents(text.replace(/,/g, "").replace(".", ","));
  }
  return parseAmountToCents(text);
}

function formatValor(raw: string): string {
  let text = raw.replace(/[^\d.,]/g, "");
  // Typed "1500.5": four or more digits before a lone dot can't be our thousands, so it is the decimal mark
  if (!text.includes(",") && /^\d{4,}\.\d{1,2}$/.test(text)) text = text.replace(".", ",");
  text = text.replace(/\./g, "");

  const hasComma = text.includes(",");
  const [integerTyped, ...afterComma] = text.split(",");
  let integer = integerTyped.replace(/^0+(?=\d)/, "");
  if (!integer && hasComma) integer = "0";
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return hasComma ? `${grouped},${afterComma.join("").slice(0, 2)}` : grouped;
}

/** "1.500" → "1.500,00", "1.500,5" → "1.500,50"; empty stays empty, text that isn't an amount stays as it is. */
export function completeValor(value: string): string {
  if (!isAmountText(value)) return value;
  const formatted = formatValor(value);
  if (!formatted) return "";
  const [integer, cents = ""] = formatted.split(",");
  return `${integer},${cents.padEnd(2, "0")}`;
}

/** A saved amount, formatted; anything that isn't an amount ("a combinar") stays as it was. */
export function formatLoadedValor(value: string): string {
  const cents = parseAmountToCents(value);
  return cents === null ? value : centsToInput(cents);
}
