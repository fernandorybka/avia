/** Blocks of a project's Ficha that can be collapsed; which ones are closed is remembered in a cookie. */
export const SHEET_SECTIONS = ["dados", "prazos", "objetivos", "arquivos", "links"] as const;
export type SheetSectionKey = (typeof SHEET_SECTIONS)[number];

export const COLLAPSED_SECTIONS_COOKIE = "avia-ficha-fechados";

/** The cookie's value ("links.arquivos") as the known section keys it holds. */
export function parseCollapsedSections(value: string | undefined): SheetSectionKey[] {
  if (!value) return [];
  const keys = value.split(".");
  return SHEET_SECTIONS.filter((section) => keys.includes(section));
}

export function serializeCollapsedSections(sections: SheetSectionKey[]): string {
  return SHEET_SECTIONS.filter((section) => sections.includes(section)).join(".");
}
