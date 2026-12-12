import { resolveCanonicalWildcardKey } from "@/lib/wildcard-catalog";
import { isValidCnpj, isValidCpf } from "./check-digits";
import { dayOf, longDateOf, monthNameOf, yearOf } from "./dates";
import { looksLikeEmail } from "./email";
import { patternMask } from "./mask";
import type { FieldKind, FieldKindSpec } from "./types";
import { completeValor, formatLoadedValor, valorMask } from "./valor";
import { parseAmountToCents } from "@/lib/money";
import { valorPorExtenso } from "./extenso";
import { proponentFieldOf } from "./project";

/**
 * Which kind a field is, from its wildcard key. Keys go through the catalog first,
 * so aliases ("MÊS ATUAL", "CELULAR") land on their canonical kind.
 */
export function fieldKind(fieldKey: string): FieldKind {
  const key = resolveCanonicalWildcardKey(fieldKey);
  // The proponent's CPF is a CPF: PROPONENTE_CPF and CPF_PROPONENTE take the kind of CPF
  const proponentField = proponentFieldOf(key);
  if (proponentField) return fieldKind(proponentField);
  return KIND_RULES.find((rule) => rule.matches(key))?.kind ?? "texto";
}

/** Matches one of these exact keys. */
const oneOf =
  (...keys: string[]) =>
  (key: string) =>
    keys.includes(key);

/** Which keys are which kind; the first rule that matches wins. */
const KIND_RULES: { kind: FieldKind; matches: (key: string) => boolean }[] = [
  { kind: "dia", matches: oneOf("DIA") },
  { kind: "mes", matches: oneOf("MES", "MES_ATUAL") },
  { kind: "ano", matches: oneOf("ANO") },
  { kind: "data", matches: oneOf("DATA") },
  { kind: "cpf", matches: oneOf("CPF") },
  { kind: "cnpj", matches: oneOf("CNPJ") },
  // CEP, ENDERECO_CEP, EMPRESA_ENDERECO_CEP…
  { kind: "cep", matches: (key) => key === "CEP" || key.endsWith("_CEP") },
  { kind: "telefone", matches: oneOf("TELEFONE") },
  { kind: "email", matches: oneOf("EMAIL") },
  { kind: "valor", matches: oneOf("PROJETO_VALOR") },
  // VALOR, VALOR_TOTAL, VALOR_CACHE…, but not the amount written out (VALOR_EXTENSO)
  { kind: "valor", matches: (key) => (key === "VALOR" || key.startsWith("VALOR_")) && !key.endsWith("_EXTENSO") },
];

const isDigit = (char: string) => /\d/.test(char);

const cpfMask = patternMask({ pattern: () => "###.###.###-##", isSignificant: isDigit });
const cnpjMask = patternMask({
  pattern: () => "##.###.###/####-##",
  isSignificant: (char) => /[0-9A-Z]/.test(char),
  normalize: (char) => char.toUpperCase(),
  // Letters alone are a word ("isento"), not a CNPJ: every CNPJ has digits
  alsoAccepts: (raw) => !/[A-Za-z]/.test(raw) || /\d/.test(raw),
});
const cepMask = patternMask({ pattern: () => "#####-###", isSignificant: isDigit });
const telefoneMask = patternMask({
  // Landlines have 8 digits after the area code, mobiles 9
  pattern: (digits) => (digits.length > 10 ? "(##) #####-####" : "(##) ####-####"),
  isSignificant: isDigit,
  extraChars: "+",
  prepare: dropCountryCode,
});

/**
 * "+55 11 99999-8888", as WhatsApp and contacts copy it, is "(11) 99999-8888": a
 * leading 55 is the country code when written with "+" or when there are too many
 * digits for a Brazilian number. (55 alone is also an area code, in Rio Grande do Sul.)
 */
function dropCountryCode(raw: string, caret: number): { raw: string; caret: number } {
  const digits = raw.replace(/\D/g, "");
  const hasCountryCode = digits.startsWith("55") && (raw.trimStart().startsWith("+") || digits.length > 11);
  if (!hasCountryCode) return { raw, caret };
  const digitsBefore = raw.slice(0, caret).replace(/\D/g, "").length;
  return { raw: digits.slice(2), caret: Math.max(0, digitsBefore - 2) };
}

/**
 * Formats a saved value with `mask` only when it is a complete value of that kind:
 * nothing but its characters and punctuation, with one of the expected lengths.
 * "não possui" or half a CPF stay exactly as they were saved.
 */
function formatIfComplete(mask: ReturnType<typeof patternMask>, lengths: number[], allowed: RegExp) {
  return (value: string) => {
    const fits = allowed.test(value) && lengths.includes(mask.significantOf(value).length);
    return fits ? mask.format(value) : value;
  };
}

/** Warns about a complete value only: while it's still being typed, nothing is wrong yet. */
function warnWhenComplete(
  mask: ReturnType<typeof patternMask>,
  length: number,
  isValid: (significant: string) => boolean,
  message: string,
) {
  return (value: string) => {
    const significant = mask.significantOf(value);
    return significant.length === length && !isValid(significant) ? message : null;
  };
}

export const KIND_SPECS: Record<FieldKind, FieldKindSpec> = {
  dia: { savedByDefault: false, today: dayOf },
  mes: { savedByDefault: false, today: monthNameOf },
  ano: { savedByDefault: false, today: yearOf },
  data: { savedByDefault: false, today: longDateOf },
  cpf: {
    input: { inputMode: "numeric" },
    mask: cpfMask,
    formatLoaded: formatIfComplete(cpfMask, [11], /^[\d.\-\s]+$/),
    warning: warnWhenComplete(cpfMask, 11, isValidCpf, "CPF inválido — confira os números."),
  },
  cnpj: {
    // The full keyboard, in capitals: since July 2026 a CNPJ may have letters
    input: { autoCapitalize: "characters" },
    mask: cnpjMask,
    formatLoaded: formatIfComplete(cnpjMask, [14], /^[0-9A-Za-z.\-/\s]+$/),
    warning: warnWhenComplete(cnpjMask, 14, isValidCnpj, "CNPJ inválido — confira os números."),
  },
  cep: {
    input: { inputMode: "numeric" },
    mask: cepMask,
    formatLoaded: formatIfComplete(cepMask, [8], /^[\d.\-\s]+$/),
  },
  telefone: {
    input: { inputMode: "tel" },
    mask: telefoneMask,
    formatLoaded: formatIfComplete(telefoneMask, [10, 11], /^[\d()\-\s]+$/),
  },
  email: {
    // inputMode, not type="email": the browser would block generating over an e-mail it dislikes
    input: { inputMode: "email" },
    warning: (value) => (value.trim() && !looksLikeEmail(value) ? "E-mail parece incompleto." : null),
  },
  valor: {
    // Amounts change from one document to the next
    savedByDefault: false,
    input: { inputMode: "decimal" },
    mask: valorMask,
    completeOnBlur: completeValor,
    formatLoaded: formatLoadedValor,
  },
  texto: {},
};

/** A field whose value is written from another one of the same model. */
export type DerivedField = { key: string; from: string };

/**
 * The fields of a model that are written from another: X_EXTENSO from the valor
 * field X, when the model has both. They stay editable; the form decides when to
 * stop following (see TemplateForm).
 */
export function derivedFields(fieldKeys: string[]): DerivedField[] {
  return fieldKeys.flatMap((key) => {
    if (!key.endsWith("_EXTENSO")) return [];
    const from = key.slice(0, -"_EXTENSO".length);
    return fieldKeys.includes(from) && fieldKind(from) === "valor" ? [{ key, from }] : [];
  });
}

/** The amount in `valor` written out, or null when it isn't an amount ("a combinar", empty). */
export function extensoOf(valor: string): string | null {
  const cents = valor.trim() ? parseAmountToCents(valor) : null;
  return cents === null ? null : valorPorExtenso(cents);
}
