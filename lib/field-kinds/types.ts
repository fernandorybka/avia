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

import type { InputHTMLAttributes } from "react";

/**
 * What the person just did to the field, as the browser's InputEvent says it:
 * `inputType` "insertText", "insertFromPaste", "deleteContentBackward" (Backspace),
 * "deleteContentForward" (Delete)…, and `data` the text typed, if any.
 */
export type Edit = { inputType?: string; data?: string | null };

/** The input attributes a kind asks for: the right keyboard on phones, mostly. */
export type InputProps = Pick<InputHTMLAttributes<HTMLInputElement>, "inputMode" | "type" | "autoCapitalize">;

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
  /** Attributes for the field's input, e.g. a number pad. */
  input?: InputProps;
  /**
   * False for values that change from one document to the next (today's date, an
   * amount): the form's "Salvar" switch starts off for them. Saved when omitted.
   */
  savedByDefault?: boolean;
}

/**
 * A mask works on the value's significant characters (digits, for most kinds):
 * `format` rebuilds the formatted text from whatever was typed, and the caret is
 * kept by counting significant characters (see `mask.ts`).
 */
export interface Mask {
  isSignificant: (char: string) => boolean;
  format: (raw: string) => string;
  /**
   * False when the value is free text rather than something this mask formats
   * ("não possui" in a CPF): then it is left exactly as typed.
   */
  accepts: (raw: string) => boolean;
  /** Turns what the person did into plain input before formatting (a pasted "1,500.50", a typed "."). */
  prepare?: (raw: string, caret: number, edit: Edit) => { raw: string; caret: number };
  /**
   * Which end the caret is counted from. Numbers grow to the left, so a valor keeps
   * the caret by the characters after it; documents keep it by those before it.
   */
  caretFrom?: "left" | "right";
}
