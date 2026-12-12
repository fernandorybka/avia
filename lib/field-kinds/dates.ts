/** Today's date as the date fields of a document write it, in Portuguese. */

// A fixed list rather than Intl, so the server, the browser and the tests always agree
const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "05" */
export function dayOf(date: Date): string {
  return String(date.getDate()).padStart(2, "0");
}

/** "dezembro" */
export function monthNameOf(date: Date): string {
  return MONTHS[date.getMonth()];
}

/** "2026" */
export function yearOf(date: Date): string {
  return String(date.getFullYear());
}

/** "5 de dezembro de 2026" */
export function longDateOf(date: Date): string {
  return `${date.getDate()} de ${monthNameOf(date)} de ${yearOf(date)}`;
}
