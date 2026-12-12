/**
 * The kind of a document field, told from its wildcard key (see `kinds.ts`).
 * "texto" is every field we know nothing special about: it behaves as plain text.
 */
export type FieldKind =
  | "dia"
  | "mes"
  | "ano"
  | "data"
  | "cpf"
  | "cnpj"
  | "cep"
  | "telefone"
  | "email"
  | "valor"
  | "texto";

/** Which way a deletion went, as the browser reports it (Backspace = backward, Delete = forward). */
export type Deleting = "backward" | "forward";

/** A field value after masking, with where the caret goes in it. */
export type MaskResult = { value: string; caret: number };

/**
 * Everything a kind of field knows how to do. Every part is optional: a kind
 * without `mask` is typed freely, one without `warning` is never flagged, and so on.
 */
export interface FieldKindSpec {
  /** The value for today's date, for fields that come filled with it. */
  today?: (date: Date) => string;
  /** Formats the value while it is typed or pasted. */
  mask?: Mask;
  /** Completes the value when the field loses focus (e.g. "1.500" → "1.500,00"). */
  completeOnBlur?: (value: string) => string;
  /** Formats a value saved earlier, but only when it fits this kind completely. */
  formatLoaded?: (value: string) => string;
  /** A non-blocking warning about a complete value that looks wrong, or null. */
  warning?: (value: string) => string | null;
}

/**
 * A mask works on the value's significant characters (digits, for most kinds):
 * `format` rebuilds the formatted text from whatever was typed, and the caret is
 * kept by counting significant characters (see `mask.ts`).
 */
export interface Mask {
  isSignificant: (char: string) => boolean;
  format: (raw: string) => string;
}
