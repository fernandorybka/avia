import { centsToInput } from "@/lib/money";
import { resolveCanonicalWildcardKey } from "@/lib/wildcard-catalog";
import { derivedFields } from "./derived";
import { proponentFieldOf } from "./proponent";

/** What a project offers to a document: its Ficha and its proponent's saved fields. */
export type ProjectFill = {
  name: string;
  lawOrCall: string | null;
  year: number | null;
  identifier: string | null;
  approvedCents: number | null;
  /** The proponent picked in the Ficha: a person, with everything saved for them. */
  proponent: { name: string; values: Record<string, string> } | null;
  /** The budget's rubricas, in the budget's order. */
  rubricas: Rubrica[];
};

/** A line of the project's budget. */
export type Rubrica = { id: string; code: string | null; name: string };

/** Fields for the rubrica's code: focusing one offers the project's rubricas to pick from. */
const RUBRICA_CODE_FIELDS = ["RUBRICA", "RUBRICA_CODIGO", "RUBRICA_NUMERO"];
const RUBRICA_NAME_FIELDS = ["NOME_RUBRICA", "RUBRICA_NOME"];

/** Rubrica fields, by catalog key: what each takes from the picked rubrica. */
// A rubrica without a code leaves the code field as it is
const FROM_RUBRICA: Record<string, (rubrica: Rubrica) => string | null> = {
  ...Object.fromEntries(RUBRICA_CODE_FIELDS.map((key) => [key, (rubrica: Rubrica) => rubrica.code])),
  ...Object.fromEntries(RUBRICA_NAME_FIELDS.map((key) => [key, (rubrica: Rubrica) => rubrica.name])),
};

/** Whether focusing this field should offer the project's rubricas. */
export function isRubricaCodeField(fieldKey: string): boolean {
  return RUBRICA_CODE_FIELDS.includes(resolveCanonicalWildcardKey(fieldKey));
}

/** Whether a picked rubrica writes this field (its code or its name). */
export function isRubricaField(fieldKey: string): boolean {
  return resolveCanonicalWildcardKey(fieldKey) in FROM_RUBRICA;
}

/** Whether the model has a field a rubrica fills, so picking one is worth offering. */
export function hasRubricaFields(fieldKeys: string[]): boolean {
  return fieldKeys.some(isRubricaField);
}

/**
 * The values a picked rubrica gives this model's fields. With none picked, nothing:
 * the fields keep what the person has saved.
 */
export function rubricaFieldValues(fieldKeys: string[], rubrica: Rubrica | null): Record<string, string> {
  if (!rubrica) return {};
  const values: Record<string, string> = {};
  for (const fieldKey of fieldKeys) {
    const value = FROM_RUBRICA[resolveCanonicalWildcardKey(fieldKey)]?.(rubrica);
    if (value != null) values[fieldKey] = value;
  }
  return values;
}

/**
 * Other names models use for the Ficha's fields. Kept here, not as catalog aliases:
 * those would rename keys of models and saved values everywhere.
 */
const PROJECT_FIELD_NAMES: Record<string, string> = {
  EDITAL: "PROJETO_EDITAL",
  LEI: "PROJETO_EDITAL",
  PROJETO_LEI: "PROJETO_EDITAL",
  PRONAC: "PROJETO_NUMERO",
  PROCESSO: "PROJETO_NUMERO",
  PROJETO_PRONAC: "PROJETO_NUMERO",
  PROJETO_PROCESSO: "PROJETO_NUMERO",
  VALOR_APROVADO: "PROJETO_VALOR",
  PROJETO_VALOR_APROVADO: "PROJETO_VALOR",
};

/** The catalog key of a field, with the project's own names resolved. */
function projectKeyOf(fieldKey: string): string {
  const key = resolveCanonicalWildcardKey(fieldKey);
  return PROJECT_FIELD_NAMES[key] ?? key;
}

/** The Ficha's fields, by catalog key. */
const FROM_PROJECT: Record<string, (fill: ProjectFill) => string | null> = {
  PROJETO: (fill) => fill.name,
  PROJETO_NOME: (fill) => fill.name,
  PROJETO_EDITAL: (fill) => fill.lawOrCall,
  PROJETO_ANO: (fill) => (fill.year === null ? null : String(fill.year)),
  PROJETO_NUMERO: (fill) => fill.identifier,
  PROJETO_VALOR: (fill) => (fill.approvedCents === null ? null : centsToInput(fill.approvedCents)),
  PROPONENTE: (fill) => fill.proponent?.name ?? null,
  PROPONENTE_NOME: (fill) => fill.proponent?.name ?? null,
};

/**
 * Fields that belong to the project rather than to the person the document is about:
 * not saved with the person by default. Any PROJETO_* counts, including ones the
 * project doesn't fill (PROJETO_DESCRICAO): they are about the project all the same.
 */
export function isProjectField(fieldKey: string): boolean {
  const key = projectKeyOf(fieldKey);
  return key === "PROJETO" || key.startsWith("PROJETO_") || key === "PROPONENTE" || proponentFieldOf(key) !== null;
}

/**
 * The values a project gives this model's fields. Every field the project answers is
 * present, empty when the project has nothing for it, so switching projects never
 * leaves the previous project's value behind.
 */
export function projectFieldValues(fieldKeys: string[], fill: ProjectFill): Record<string, string> {
  const values: Record<string, string> = {};
  const written = new Set(derivedFields(fieldKeys).map((d) => d.key));
  for (const fieldKey of fieldKeys) {
    // Written from its source field (PROJETO_VALOR_EXTENSO from PROJETO_VALOR), not from the project
    if (written.has(fieldKey)) continue;
    const key = projectKeyOf(fieldKey);
    const fromProject = FROM_PROJECT[key];
    if (fromProject) {
      values[fieldKey] = fromProject(fill) ?? "";
      continue;
    }
    const proponentField = proponentFieldOf(key);
    if (proponentField) {
      const saved = fill.proponent?.values ?? {};
      values[fieldKey] = saved[proponentField] ?? saved[resolveCanonicalWildcardKey(proponentField)] ?? "";
    }
  }
  return values;
}
