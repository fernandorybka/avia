import { centsToInput, parseAmountToCents } from "@/lib/money";
import type { Mask } from "./types";

/**
 * Amounts as Brazilian documents write them: "1.234,56". Dots for thousands are put
 * in while typing; the comma for the cents is typed by the person.
 */
export const valorMask: Mask = {
  isSignificant: (char) => /[\d,]/.test(char),
  format: formatValor,
};

function formatValor(raw: string): string {
  let text = raw.replace(/[^\d.,]/g, "");
  // Pasted "1500.5": four or more digits before a lone dot can't be our thousands, so it is the decimal mark
  if (!text.includes(",") && /^\d{4,}\.\d{1,2}$/.test(text)) text = text.replace(".", ",");
  text = text.replace(/\./g, "");

  const hasComma = text.includes(",");
  const [integerTyped, ...afterComma] = text.split(",");
  let integer = integerTyped.replace(/^0+(?=\d)/, "");
  if (!integer && hasComma) integer = "0";
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return hasComma ? `${grouped},${afterComma.join("").slice(0, 2)}` : grouped;
}

/** "1.500" → "1.500,00", "1.500,5" → "1.500,50"; empty stays empty. */
export function completeValor(value: string): string {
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
