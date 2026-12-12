import { resolveCanonicalWildcardKey } from "@/lib/wildcard-catalog";
import { isValidCnpj, isValidCpf } from "./check-digits";
import { dayOf, longDateOf, monthNameOf, yearOf } from "./dates";
import { looksLikeEmail } from "./email";
import { patternMask } from "./mask";
import type { FieldKind, FieldKindSpec } from "./types";
import { completeValor, formatLoadedValor, valorMask } from "./valor";

/**
 * Which kind a field is, from its wildcard key. Keys go through the catalog first,
 * so aliases ("MÊS ATUAL", "CELULAR") land on their canonical kind.
 */
export function fieldKind(fieldKey: string): FieldKind {
  const key = resolveCanonicalWildcardKey(fieldKey);
  const byKey = KIND_BY_KEY[key];
  if (byKey) return byKey;
  if ((key === "VALOR" || key.startsWith("VALOR_")) && !key.endsWith("_EXTENSO")) return "valor";
  return "texto";
}

const KIND_BY_KEY: Record<string, FieldKind> = {
  DIA: "dia",
  MES: "mes",
  MES_ATUAL: "mes",
  ANO: "ano",
  DATA: "data",
  CPF: "cpf",
  CNPJ: "cnpj",
  CEP: "cep",
  ENDERECO_CEP: "cep",
  TELEFONE: "telefone",
  EMAIL: "email",
};

const isDigit = (char: string) => /\d/.test(char);

const cpfMask = patternMask({ pattern: () => "###.###.###-##", isSignificant: isDigit });
const cnpjMask = patternMask({
  pattern: () => "##.###.###/####-##",
  isSignificant: (char) => /[0-9A-Z]/.test(char),
  normalize: (char) => char.toUpperCase(),
});
const cepMask = patternMask({ pattern: () => "#####-###", isSignificant: isDigit });
const telefoneMask = patternMask({
  // Landlines have 8 digits after the area code, mobiles 9
  pattern: (digits) => (digits.length > 10 ? "(##) #####-####" : "(##) ####-####"),
  isSignificant: isDigit,
});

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
  dia: { today: dayOf },
  mes: { today: monthNameOf },
  ano: { today: yearOf },
  data: { today: longDateOf },
  cpf: {
    mask: cpfMask,
    formatLoaded: formatIfComplete(cpfMask, [11], /^[\d.\-\s]+$/),
    warning: warnWhenComplete(cpfMask, 11, isValidCpf, "CPF inválido — confira os números."),
  },
  cnpj: {
    mask: cnpjMask,
    formatLoaded: formatIfComplete(cnpjMask, [14], /^[0-9A-Za-z.\-/\s]+$/),
    warning: warnWhenComplete(cnpjMask, 14, isValidCnpj, "CNPJ inválido — confira os números."),
  },
  cep: {
    mask: cepMask,
    formatLoaded: formatIfComplete(cepMask, [8], /^[\d.\-\s]+$/),
  },
  telefone: {
    mask: telefoneMask,
    formatLoaded: formatIfComplete(telefoneMask, [10, 11], /^[\d()\-\s]+$/),
  },
  email: {
    warning: (value) => (value.trim() && !looksLikeEmail(value) ? "E-mail parece incompleto." : null),
  },
  valor: {
    mask: valorMask,
    completeOnBlur: completeValor,
    formatLoaded: formatLoadedValor,
  },
  texto: {},
};
