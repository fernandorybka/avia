import { resolveCanonicalWildcardKey } from "@/lib/wildcard-catalog";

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
