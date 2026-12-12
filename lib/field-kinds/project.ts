import { centsToInput } from "@/lib/money";
import { resolveCanonicalWildcardKey } from "@/lib/wildcard-catalog";

/** What a project offers to a document: its Ficha and its proponent's saved fields. */
export type ProjectFill = {
  name: string;
  lawOrCall: string | null;
  year: number | null;
  identifier: string | null;
  approvedCents: number | null;
  /** The proponent picked in the Ficha: a person, with everything saved for them. */
  proponent: { name: string; values: Record<string, string> } | null;
};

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
 * The proponent's own field a key asks for: PROPONENTE_CPF and CPF_PROPONENTE are
 * the proponent's CPF. Null when the key isn't about the proponent.
 */
export function proponentFieldOf(fieldKey: string): string | null {
  const key = resolveCanonicalWildcardKey(fieldKey);
  if (key.startsWith("PROPONENTE_")) return key.slice("PROPONENTE_".length) || null;
  if (key.endsWith("_PROPONENTE")) return key.slice(0, -"_PROPONENTE".length) || null;
  return null;
}

/**
 * Fields that belong to the project rather than to the person the document is about:
 * not saved with the person by default.
 */
export function isProjectField(fieldKey: string): boolean {
  const key = resolveCanonicalWildcardKey(fieldKey);
  return key === "PROJETO" || key.startsWith("PROJETO_") || key === "PROPONENTE" || proponentFieldOf(key) !== null;
}

/**
 * The values a project gives this model's fields. Every field the project answers is
 * present, empty when the project has nothing for it, so switching projects never
 * leaves the previous project's value behind.
 */
export function projectFieldValues(fieldKeys: string[], fill: ProjectFill): Record<string, string> {
  const values: Record<string, string> = {};
  for (const fieldKey of fieldKeys) {
    const key = resolveCanonicalWildcardKey(fieldKey);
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
