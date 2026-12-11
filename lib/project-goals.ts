/** Longest text of one goal, checked again on the server. */
export const MAX_GOAL_LENGTH = 500;

// A list marker at the start of a line: hyphen and dashes, bullets, asterisk, checkbox-like "[ ]"
const LIST_MARKER = /^\s*(?:[-–—•●◦▪▫∙·*+‣⁃]|\[\s?[xX]?\s?\])\s*/;

/**
 * Text pasted or typed into "Objetivos e metas", one goal per line: list markers at the
 * start are dropped and blank lines skipped. Numbers are kept ("10 apresentações").
 */
export function splitGoals(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(LIST_MARKER, "").trim())
    .filter((line) => line.length > 0);
}
