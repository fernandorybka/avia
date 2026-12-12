/**
 * Amounts written out in Portuguese, as contracts put them after the number:
 * "R$ 1.500,50 (mil e quinhentos reais e cinquenta centavos)".
 */

const UNITS = [
  "zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
  "dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove",
];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = [
  "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos",
  "seiscentos", "setecentos", "oitocentos", "novecentos",
];

/** Groups of three digits above the units, with their singular and plural names. */
const SCALES: { singular: string; plural: string }[] = [
  { singular: "", plural: "" },
  { singular: "mil", plural: "mil" },
  { singular: "milhão", plural: "milhões" },
  { singular: "bilhão", plural: "bilhões" },
  { singular: "trilhão", plural: "trilhões" },
];

/** Larger amounts aren't written out: beyond this, cents lose precision as numbers. */
export const MAX_EXTENSO_CENTS = Number.MAX_SAFE_INTEGER;

/** 1–999: "cem", "cento e um", "duzentos e trinta e quatro". */
function upTo999(n: number): string {
  if (n === 100) return "cem";
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds) parts.push(HUNDREDS[hundreds]);
  if (rest >= 20) parts.push(TENS[Math.floor(rest / 10)] + (rest % 10 ? ` e ${UNITS[rest % 10]}` : ""));
  else if (rest) parts.push(UNITS[rest]);
  return parts.join(" e ");
}

/** A whole number written out: "mil duzentos e cinquenta", "dois milhões e quinhentos mil". */
function wholeNumber(n: number): string {
  if (n === 0) return UNITS[0];
  const groups: { value: number; scale: number }[] = [];
  for (let scale = 0, rest = n; rest > 0; scale++, rest = Math.floor(rest / 1000)) {
    if (rest % 1000) groups.unshift({ value: rest % 1000, scale });
  }
  return groups
    .map(({ value, scale }, i) => {
      const { singular, plural } = SCALES[scale];
      let text: string;
      if (scale === 0) text = upTo999(value);
      else if (scale === 1) text = value === 1 ? "mil" : `${upTo999(value)} mil`;
      else text = `${upTo999(value)} ${value === 1 ? singular : plural}`;
      // "e" before the last group when it is under 100 or round hundreds: "mil e um", "mil e trezentos"
      const isLast = i === groups.length - 1;
      const joiner = i === 0 ? "" : isLast && (value < 100 || value % 100 === 0) ? " e " : " ";
      return joiner + text;
    })
    .join("");
}

/** Cents as Brazilian money written out: 150050 → "mil e quinhentos reais e cinquenta centavos". */
export function valorPorExtenso(cents: number): string {
  const reais = Math.floor(cents / 100);
  const centavos = cents % 100;

  const parts: string[] = [];
  if (reais > 0 || centavos === 0) {
    // "um milhão de reais", but "um milhão e mil reais"
    const of = reais >= 1_000_000 && reais % 1_000_000 === 0 ? " de" : "";
    parts.push(`${wholeNumber(reais)}${of} ${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos > 0) parts.push(`${wholeNumber(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`);
  return parts.join(" e ");
}
