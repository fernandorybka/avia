/** Check digits of CPF and CNPJ (mod 11), the numbers' own way of catching typos. */

/** `digits`: the 11 digits of a CPF, without punctuation. */
export function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || allSame(digits)) return false;
  const values = Array.from(digits, Number);
  return (
    checkDigit(values.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]) === values[9] &&
    checkDigit(values.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === values[10]
  );
}

/**
 * `chars`: the 14 characters of a CNPJ, without punctuation, uppercase. Since July
 * 2026 the first 12 may be letters; each counts as its char code minus 48, which
 * leaves digits with their own value.
 */
export function isValidCnpj(chars: string): boolean {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(chars) || allSame(chars)) return false;
  const values = Array.from(chars, (char) => char.charCodeAt(0) - 48);
  return (
    checkDigit(values.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === values[12] &&
    checkDigit(values.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === values[13]
  );
}

function checkDigit(values: number[], weights: number[]): number {
  const rest = values.reduce((sum, value, i) => sum + value * weights[i], 0) % 11;
  return rest < 2 ? 0 : 11 - rest;
}

function allSame(text: string): boolean {
  return text.split("").every((char) => char === text[0]);
}
