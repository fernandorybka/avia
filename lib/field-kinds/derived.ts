import { parseAmountToCents } from "@/lib/money";
import { resolveCanonicalWildcardKey } from "@/lib/wildcard-catalog";
import { MAX_EXTENSO_CENTS, valorPorExtenso } from "./extenso";
import { fieldKind } from "./kinds";
import type { FieldKind } from "./types";

/**
 * Fields written from another field of the same model, by name: X_EXTENSO is the
 * valor field X written out. To add one, add a rule; the form and the defaults
 * pick it up.
 */
type DerivedRule = {
  suffix: string;
  /** The kind the source field must be. */
  sourceKind: FieldKind;
  /** The derived text from the source's value; null when there is nothing to write from. */
  write: (sourceValue: string) => string | null;
};

const DERIVED_RULES: DerivedRule[] = [{ suffix: "_EXTENSO", sourceKind: "valor", write: extensoOf }];

/** A field whose value is written from another one of the same model. */
export type DerivedField = { key: string; from: string };

/** The rule and source key name for a field named like a derived one, if any. */
function ruleFor(fieldKey: string): { rule: DerivedRule; sourceName: string } | null {
  const key = resolveCanonicalWildcardKey(fieldKey);
  for (const rule of DERIVED_RULES) {
    if (key.endsWith(rule.suffix) && key.length > rule.suffix.length) {
      return { rule, sourceName: key.slice(0, -rule.suffix.length) };
    }
  }
  return null;
}

/**
 * The fields of a model written from another of its fields, with the field each
 * follows. Names are compared as the catalog resolves them.
 */
export function derivedFields(fieldKeys: string[]): DerivedField[] {
  return fieldKeys.flatMap((key) => {
    const match = ruleFor(key);
    if (!match) return [];
    const sourceName = resolveCanonicalWildcardKey(match.sourceName);
    const from = fieldKeys.find((other) => other !== key && resolveCanonicalWildcardKey(other) === sourceName);
    return from && fieldKind(from) === match.rule.sourceKind ? [{ key, from }] : [];
  });
}

/**
 * The source field a derived field is named after (VALOR for VALOR_EXTENSO), when that
 * name is of the right kind, whether or not the model has it.
 */
export function derivedSourceOf(fieldKey: string): string | null {
  const match = ruleFor(fieldKey);
  return match && fieldKind(match.sourceName) === match.rule.sourceKind ? match.sourceName : null;
}

/** The derived field's text from its source's value; null when there is nothing to write from. */
export function derivedValue(fieldKey: string, sourceValue: string): string | null {
  return ruleFor(fieldKey)?.rule.write(sourceValue) ?? null;
}

/** The amount in `valor` written out, or null when it isn't an amount ("a combinar", empty, too large). */
export function extensoOf(valor: string): string | null {
  const cents = valor.trim() ? parseAmountToCents(valor) : null;
  if (cents === null || !Number.isSafeInteger(cents) || cents > MAX_EXTENSO_CENTS) return null;
  return valorPorExtenso(cents);
}
