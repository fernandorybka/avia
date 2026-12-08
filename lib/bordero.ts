import * as z from "zod";

/*
 * Borderô: box office history, one record per performance. Every total is computed here, never
 * stored, so the numbers on every screen agree. Formulas (docs/plans/2026-12-03-bordero.md):
 *   audience  = free + pqp payers + full + half + guests
 *   box office = pqp amount + full × full price + half × half price
 *   result    = box office − venue share − expenses + fee (cachê)
 */

export const KIND_SUGGESTIONS = ["Temporada", "Festival", "Ocupação", "Circulação", "Sesc", "Evento"];

export const COUNT_FIELDS = ["freeCount", "pqpCount", "fullCount", "halfCount", "guestCount"] as const;
export const MONEY_FIELDS = ["pqpAmount", "fullPrice", "halfPrice", "venueShare", "expenses", "fee"] as const;
export const TEXT_FIELDS = ["time", "city", "venue", "kind", "event", "conditions", "notes"] as const;

type CountField = (typeof COUNT_FIELDS)[number];
type MoneyField = (typeof MONEY_FIELDS)[number];
type TextField = (typeof TEXT_FIELDS)[number];

/** Everything typed for one performance (show by name, so a new show can be created on save). */
export type PerformanceInput = { showName: string; date: string } & Record<CountField | MoneyField, number> &
  Record<TextField, string>;

export type BorderoPerformance = PerformanceInput & { id: string; showId: string; createdAt: string };

export type BorderoShow = { id: string; name: string; performances: number };

export const FIELD_LABELS: Record<CountField | MoneyField, string> = {
  freeCount: "Franca",
  pqpCount: "Pagantes PQP",
  fullCount: "Inteiras",
  halfCount: "Meias",
  guestCount: "Convites",
  pqpAmount: "PQP",
  fullPrice: "Valor Inteira",
  halfPrice: "Valor Meia",
  venueShare: "Valor Espaço",
  expenses: "Gastos",
  fee: "Cachê",
};

export const MAX_COUNT = 100_000;
export const MAX_MONEY = 10_000_000;
const TEXT_LIMITS: Record<TextField, number> = {
  time: 20,
  city: 120,
  venue: 200,
  kind: 60,
  event: 200,
  conditions: 500,
  notes: 2000,
};

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    year >= 1900 && year <= 2200 && date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const countSchema = z.number().int("Use números inteiros nas contagens.").min(0, "Contagens não podem ser negativas.").max(MAX_COUNT, "Contagem grande demais.");
const moneySchema = z.number().min(0, "Valores não podem ser negativos.").max(MAX_MONEY, "Valor grande demais.").transform(round2);

/** Server-side validation of one performance (form and import use the same rules). */
export const performanceSchema = z.object({
  showName: z.string().trim().min(1, "Informe o espetáculo.").max(200, "Nome do espetáculo muito longo."),
  date: z.string().refine(isValidIsoDate, "Data inválida."),
  ...Object.fromEntries(COUNT_FIELDS.map((field) => [field, countSchema])),
  ...Object.fromEntries(MONEY_FIELDS.map((field) => [field, moneySchema])),
  ...Object.fromEntries(
    TEXT_FIELDS.map((field) => [field, z.string().trim().max(TEXT_LIMITS[field], "Texto muito longo.")])
  ),
}) as unknown as z.ZodType<PerformanceInput>;

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function emptyPerformance(showName = ""): PerformanceInput {
  return {
    showName,
    date: "",
    ...(Object.fromEntries(COUNT_FIELDS.map((field) => [field, 0])) as Record<CountField, number>),
    ...(Object.fromEntries(MONEY_FIELDS.map((field) => [field, 0])) as Record<MoneyField, number>),
    ...(Object.fromEntries(TEXT_FIELDS.map((field) => [field, ""])) as Record<TextField, string>),
  };
}

/* ---------- Figures ---------- */

type Figures = Pick<PerformanceInput, CountField | MoneyField>;

export function audienceOf(p: Figures): number {
  return p.freeCount + p.pqpCount + p.fullCount + p.halfCount + p.guestCount;
}

export function boxOfficeOf(p: Figures): number {
  return round2(p.pqpAmount + p.fullCount * p.fullPrice + p.halfCount * p.halfPrice);
}

export function resultOf(p: Figures): number {
  return round2(boxOfficeOf(p) - p.venueShare - p.expenses + p.fee);
}

/** Order used everywhere: by date, then time as typed, then creation. */
export function comparePerformances(
  a: { date: string; time: string; createdAt?: string },
  b: { date: string; time: string; createdAt?: string }
): number {
  return (
    a.date.localeCompare(b.date) ||
    a.time.localeCompare(b.time, "pt-BR", { numeric: true }) ||
    (a.createdAt ?? "").localeCompare(b.createdAt ?? "")
  );
}

/** The "#" column of the spreadsheet: 1, 2, 3… per show, in date order. */
export function numberPerformances(performances: BorderoPerformance[]): Map<string, number> {
  const numbers = new Map<string, number>();
  const counters = new Map<string, number>();
  for (const performance of [...performances].sort(comparePerformances)) {
    const next = (counters.get(performance.showId) ?? 0) + 1;
    counters.set(performance.showId, next);
    numbers.set(performance.id, next);
  }
  return numbers;
}

/* ---------- Aggregation (the "Totais" tab, and more) ---------- */

export type Totals = {
  count: number;
  audience: number;
  boxOffice: number;
  fees: number;
  venueShare: number;
  expenses: number;
  result: number;
  firstDate: string | null;
  lastDate: string | null;
  avgAudience: number;
  avgResult: number;
  /** Box office ÷ audience (fees excluded), like the spreadsheet's "receita por espectador". */
  perSpectator: number;
};

export function totalsOf(performances: (Figures & { date: string })[]): Totals {
  let audience = 0;
  let boxOffice = 0;
  let fees = 0;
  let venueShare = 0;
  let expenses = 0;
  let firstDate: string | null = null;
  let lastDate: string | null = null;

  for (const p of performances) {
    audience += audienceOf(p);
    boxOffice += boxOfficeOf(p);
    fees += p.fee;
    venueShare += p.venueShare;
    expenses += p.expenses;
    if (!firstDate || p.date < firstDate) firstDate = p.date;
    if (!lastDate || p.date > lastDate) lastDate = p.date;
  }

  const count = performances.length;
  const result = round2(boxOffice - venueShare - expenses + fees);
  return {
    count,
    audience,
    boxOffice: round2(boxOffice),
    fees: round2(fees),
    venueShare: round2(venueShare),
    expenses: round2(expenses),
    result,
    firstDate,
    lastDate,
    avgAudience: count ? audience / count : 0,
    avgResult: count ? round2(result / count) : 0,
    perSpectator: audience ? round2(boxOffice / audience) : 0,
  };
}

export type Group = Totals & { key: string; label: string; sublabel?: string; performances: BorderoPerformance[] };

/** Groups and totals; the label/sublabel come from the group's first performance in date order. */
export function groupPerformances(
  performances: BorderoPerformance[],
  keyOf: (p: BorderoPerformance) => string,
  labelOf: (p: BorderoPerformance) => { label: string; sublabel?: string }
): Group[] {
  const groups = new Map<string, BorderoPerformance[]>();
  for (const performance of [...performances].sort(comparePerformances)) {
    const key = keyOf(performance);
    groups.set(key, [...(groups.get(key) ?? []), performance]);
  }
  return Array.from(groups, ([key, items]) => ({ key, ...labelOf(items[0]), ...totalsOf(items), performances: items }));
}

const orBlank = (text: string, blank: string) => text.trim() || blank;
const fold = (text: string) => text.trim().toLocaleLowerCase("pt-BR");

/* Group keys, shared with the analysis cuts so a cut matches its group exactly */
export const eventKey = (p: BorderoPerformance) => `${p.showId}|${fold(p.event)}`;
export const kindKey = (p: BorderoPerformance) => fold(p.kind);
export const cityKey = (p: BorderoPerformance) => fold(p.city);
export const venueKey = (p: BorderoPerformance) => `${fold(p.city)}|${fold(p.venue)}`;

export function groupByEvent(performances: BorderoPerformance[]): Group[] {
  return groupPerformances(
    performances,
    eventKey,
    (p) => ({ label: orBlank(p.event, "Sem evento"), sublabel: p.showName })
  );
}

export function groupByShow(performances: BorderoPerformance[]): Group[] {
  return groupPerformances(performances, (p) => p.showId, (p) => ({ label: p.showName }));
}

export function groupByYear(performances: BorderoPerformance[]): Group[] {
  return groupPerformances(performances, (p) => p.date.slice(0, 4), (p) => ({ label: p.date.slice(0, 4) }));
}

export function groupByKind(performances: BorderoPerformance[]): Group[] {
  return groupPerformances(performances, kindKey, (p) => ({ label: orBlank(p.kind, "Sem tipo") }));
}

export function groupByCity(performances: BorderoPerformance[]): Group[] {
  return groupPerformances(performances, cityKey, (p) => ({ label: orBlank(p.city, "Sem cidade") }));
}

export function groupByVenue(performances: BorderoPerformance[]): Group[] {
  return groupPerformances(
    performances,
    venueKey,
    (p) => ({ label: orBlank(p.venue, "Sem local"), sublabel: p.city.trim() || undefined })
  );
}

/** Distinct values (first spelling wins), most used first, for autocomplete. */
export function suggestions(values: string[]): string[] {
  const counts = new Map<string, { text: string; count: number }>();
  for (const value of values) {
    const text = value.trim();
    if (!text) continue;
    const entry = counts.get(fold(text));
    if (entry) entry.count++;
    else counts.set(fold(text), { text, count: 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, "pt-BR")).map((e) => e.text);
}

/** Same show, day, time and venue: treated as the same performance when importing. */
export function performanceIdentity(p: { showName: string; date: string; time: string; venue: string }): string {
  return [fold(p.showName), p.date, fold(p.time).replace(/\s/g, ""), fold(p.venue)].join("|");
}

/* ---------- Formatting ---------- */

export function formatDateBR(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export function formatAudience(value: number): string {
  return Math.round(value).toLocaleString("pt-BR");
}

/* ---------- Import: cells pasted from Google Sheets / Excel ---------- */

export const MAX_PASTE_LENGTH = 200_000;
export const MAX_IMPORT_ROWS = 2000;

/** Header → field. Keys are normalized (lowercase, no accents, single spaces). */
const HEADER_ALIASES: Record<string, string> = {
  espetaculo: "showName",
  data: "date",
  horario: "time",
  hora: "time",
  cidade: "city",
  local: "venue",
  espaco: "venue",
  tipo: "kind",
  evento: "event",
  condicoes: "conditions",
  franca: "freeCount",
  "pagantes pqp": "pqpCount",
  pqp: "pqpAmount",
  inteiras: "fullCount",
  meias: "halfCount",
  convites: "guestCount",
  "valor inteira": "fullPrice",
  "valor meia": "halfPrice",
  "total publico": "totalAudience",
  publico: "totalAudience",
  "receita bilheteria": "sheetBoxOffice",
  bilheteria: "sheetBoxOffice",
  "valor espaco": "venueShare",
  gastos: "expenses",
  cache: "fee",
  receita: "sheetResult",
  resultado: "sheetResult",
  "seguidores face": "followers",
  observacoes: "notes",
};

function normalizeHeader(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Tab-separated text as copied from a spreadsheet; cells with tabs/newlines come quoted. */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === "") {
      quoted = true;
    } else if (char === "\t") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** dd/mm/aaaa (also dd/mm/aa and aaaa-mm-dd) → aaaa-mm-dd, or null. */
export function parseDateBR(text: string): string | null {
  const value = text.trim();
  let iso: string | null = null;
  const br = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (br) {
    const year = br[3].length === 2 ? `20${br[3]}` : br[3];
    iso = `${year}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    iso = value;
  }
  return iso && isValidIsoDate(iso) ? iso : null;
}

/**
 * Amount as pasted, in reais. Empty = 0. Accepts pt-BR ("R$ 1.234,56", "147,35") and en-US
 * ("R$ 1,234.56", "147.35") formats: with both separators, the last one is the decimal point.
 */
export function parseSheetAmount(text: string): number | null {
  const value = text.replace(/R\$/gi, "").replace(/\s/g, "");
  if (!value || value === "-") return 0;
  if (!/^[\d.,]+$/.test(value)) return null;

  let normalized: string;
  const lastComma = value.lastIndexOf(",");
  const lastDot = value.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    const decimal = lastComma > lastDot ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    normalized = value.split(thousands).join("").replace(decimal, ".");
  } else if (lastComma !== -1) {
    normalized = value.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(value)) {
    normalized = value.replace(/\./g, "");
  } else {
    normalized = value;
  }

  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return round2(Number(normalized));
}

export function parseSheetCount(text: string): number | null {
  const value = text.trim().replace(/\.(?=\d{3}\b)/g, "");
  if (!value || value === "-") return 0;
  if (!/^\d+([.,]0+)?$/.test(value)) return null;
  return Number.parseInt(value, 10);
}

export type ImportIssue = { line: number; message: string };
export type ImportRow = PerformanceInput & { line: number };
export type ImportParse = {
  rows: ImportRow[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
  /** Columns recognized in the header, for the preview */
  columns: string[];
};

/**
 * Reads cells pasted from the old spreadsheet. The header row decides which column is which, so
 * column order doesn't matter and unknown columns are ignored. Runs both in the browser (preview)
 * and on the server (the import itself), never trusting the preview.
 */
export function parseBorderoPaste(text: string): ImportParse {
  const result: ImportParse = { rows: [], errors: [], warnings: [], columns: [] };
  if (text.length > MAX_PASTE_LENGTH) {
    result.errors.push({ line: 0, message: "Texto grande demais. Importe em partes (até 200 KB por vez)." });
    return result;
  }

  const table = parseTsv(text);
  const headerIndex = table.findIndex((row) => row.some((cell) => cell.trim()));
  if (headerIndex === -1) return result;

  const columns = new Map<string, number>();
  table[headerIndex].forEach((cell, index) => {
    const field = HEADER_ALIASES[normalizeHeader(cell)];
    if (field && !columns.has(field)) columns.set(field, index);
  });
  result.columns = [...columns.keys()];

  if (!columns.has("showName") || !columns.has("date")) {
    result.errors.push({
      line: headerIndex + 1,
      message: "Não achei o cabeçalho. Copie junto a primeira linha da planilha (precisa ter pelo menos Espetáculo e Data).",
    });
    return result;
  }

  const dataRows = table.slice(headerIndex + 1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    result.errors.push({ line: 0, message: `No máximo ${MAX_IMPORT_ROWS} linhas por importação.` });
    return result;
  }

  dataRows.forEach((cells, offset) => {
    const line = headerIndex + offset + 2;
    const get = (field: string) => {
      const index = columns.get(field);
      return index === undefined ? "" : (cells[index] ?? "");
    };
    if (!cells.some((cell) => cell.trim())) return;

    const problems: string[] = [];
    const input = emptyPerformance(get("showName").trim());
    if (!input.showName) problems.push("sem espetáculo");

    const date = parseDateBR(get("date"));
    if (date) input.date = date;
    else problems.push(`data inválida "${get("date").trim()}"`);

    for (const field of TEXT_FIELDS) input[field] = get(field).trim();

    for (const field of COUNT_FIELDS) {
      const value = parseSheetCount(get(field));
      if (value === null) problems.push(`${FIELD_LABELS[field]} inválido "${get(field).trim()}"`);
      else input[field] = value;
    }
    for (const field of MONEY_FIELDS) {
      const value = parseSheetAmount(get(field));
      if (value === null) problems.push(`${FIELD_LABELS[field]} inválido "${get(field).trim()}"`);
      else input[field] = value;
    }

    if (problems.length) {
      result.errors.push({ line, message: problems.join("; ") });
      return;
    }

    // The sheet has a typed total instead of "pagantes PQP": the difference is who paid what they could
    const total = columns.has("totalAudience") ? parseSheetCount(get("totalAudience")) : null;
    if (total !== null && !columns.has("pqpCount")) {
      const counted = input.freeCount + input.fullCount + input.halfCount + input.guestCount;
      if (total >= counted) input.pqpCount = total - counted;
      else result.warnings.push({ line, message: `público total (${total}) menor que a soma dos ingressos (${counted}); vale a soma` });
    }

    const followers = get("followers").trim();
    if (followers) input.notes = [input.notes, `Seguidores face: ${followers}`].filter(Boolean).join("\n");

    const checked = performanceSchema.safeParse(input);
    if (!checked.success) {
      result.errors.push({ line, message: checked.error.issues[0]?.message ?? "linha inválida" });
      return;
    }

    const sheetBoxOffice = columns.has("sheetBoxOffice") ? parseSheetAmount(get("sheetBoxOffice")) : null;
    if (sheetBoxOffice !== null && Math.abs(sheetBoxOffice - boxOfficeOf(input)) >= 0.01) {
      result.warnings.push({ line, message: `bilheteria na planilha ${sheetBoxOffice.toFixed(2)}, calculada ${boxOfficeOf(input).toFixed(2)}` });
    }
    const sheetResult = columns.has("sheetResult") ? parseSheetAmount(get("sheetResult")) : null;
    if (sheetResult !== null && get("sheetResult").trim() && Math.abs(sheetResult - resultOf(input)) >= 0.01) {
      result.warnings.push({ line, message: `receita na planilha ${sheetResult.toFixed(2)}, calculada ${resultOf(input).toFixed(2)}` });
    }

    result.rows.push({ ...checked.data, line });
  });

  return result;
}

/* ---------- CSV export (same columns as the old spreadsheet) ---------- */

function csvCell(value: string | number): string {
  const text = typeof value === "number" ? String(value).replace(".", ",") : value;
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function performancesToCsv(performances: BorderoPerformance[]): string {
  const numbers = numberPerformances(performances);
  const header = [
    "Espetáculo", "#", "Data", "Horário", "Cidade", "Local", "Tipo", "Evento", "Condições", "Franca", "Pagantes PQP",
    "PQP", "Inteiras", "Meias", "Convites", "Valor Inteira", "Valor Meia", "Total Público", "Receita Bilheteria",
    "Valor Espaço", "Gastos", "Cachê", "Receita", "Observações",
  ];
  const rows = [...performances].sort(comparePerformances).map((p) => [
    p.showName, numbers.get(p.id) ?? "", formatDateBR(p.date), p.time, p.city, p.venue, p.kind, p.event, p.conditions,
    p.freeCount, p.pqpCount, p.pqpAmount, p.fullCount, p.halfCount, p.guestCount, p.fullPrice, p.halfPrice,
    audienceOf(p), boxOfficeOf(p), p.venueShare, p.expenses, p.fee, resultOf(p), p.notes,
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(";")).join("\n");
}

/* ---------- Markdown export ---------- */

function mdCell(value: string | number): string {
  return String(value).replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ").trim() || " ";
}

function mdMoney(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/ /g, " ");
}

/**
 * Markdown report of the given performances, in the order given: a table (one per year when
 * byYear) with subtotals and a final total. Money columns only when `values` is on.
 */
export function performancesToMarkdown(
  performances: BorderoPerformance[],
  options: { values: boolean; byYear: boolean; title?: string; subtitle?: string; numbers?: Map<string, number> }
): string {
  const numbers = options.numbers ?? numberPerformances(performances);
  const header = ["#", "Data", "Hora", "Espetáculo", "Evento", "Tipo", "Local", "Cidade", "Público"];
  const moneyHeader = ["Bilheteria", "Espaço", "Gastos", "Cachê", "Resultado"];
  const columns = options.values ? [...header, ...moneyHeader] : header;
  const align = columns.map((_, index) => (index === 0 || index >= 8 ? "--:" : "---"));

  const row = (p: BorderoPerformance) => {
    const cells: (string | number)[] = [
      numbers.get(p.id) ?? "", formatDateBR(p.date), p.time, p.showName, p.event, p.kind, p.venue, p.city, audienceOf(p),
    ];
    if (options.values) {
      cells.push(mdMoney(boxOfficeOf(p)), mdMoney(p.venueShare), mdMoney(p.expenses), mdMoney(p.fee), mdMoney(resultOf(p)));
    }
    return `| ${cells.map(mdCell).join(" | ")} |`;
  };

  const summary = (rows: BorderoPerformance[]) => {
    const totals = totalsOf(rows);
    const parts = [
      `${totals.count} ${totals.count === 1 ? "apresentação" : "apresentações"}`,
      `${formatAudience(totals.audience)} pessoas (média ${formatAudience(totals.avgAudience)})`,
    ];
    if (options.values) {
      parts.push(`bilheteria ${mdMoney(totals.boxOffice)}`, `cachês ${mdMoney(totals.fees)}`, `resultado ${mdMoney(totals.result)}`);
    }
    return parts.join(" · ");
  };

  const table = (rows: BorderoPerformance[]) =>
    [`| ${columns.join(" | ")} |`, `| ${align.join(" | ")} |`, ...rows.map(row)].join("\n");

  const lines = [`# ${options.title ?? "Borderô"}`, ""];
  if (options.subtitle) lines.push(options.subtitle, "");

  if (performances.length === 0) {
    lines.push("Nenhuma apresentação.");
    return lines.join("\n") + "\n";
  }

  if (options.byYear) {
    const years = [...new Set(performances.map((p) => p.date.slice(0, 4)))];
    for (const year of years) {
      const rows = performances.filter((p) => p.date.startsWith(year));
      lines.push(`## ${year}`, "", summary(rows), "", table(rows), "");
    }
  } else {
    lines.push(table(performances), "");
  }

  lines.push("## Total", "", summary(performances));
  return lines.join("\n") + "\n";
}
