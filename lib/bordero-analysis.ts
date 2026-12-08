/**
 * Analysis screen state: page-wide cuts ("recorte"), the "Detalhar por" tab and its sort,
 * all kept in the URL. Pure functions; the screen is components/bordero/BorderoAnalysis.tsx.
 */
import {
  cityKey,
  eventKey,
  groupByCity,
  groupByEvent,
  groupByKind,
  groupByShow,
  groupByVenue,
  kindKey,
  venueKey,
  type BorderoPerformance,
  type Group,
} from "./bordero";

export type Dimension = "event" | "show" | "kind" | "city" | "venue";
export type CutKey = "year" | "event" | "kind" | "city" | "venue";
export type Cuts = Partial<Record<CutKey, string>>;

export type SortColumn =
  | "label"
  | "start"
  | "count"
  | "audience"
  | "avgAudience"
  | "boxOffice"
  | "fees"
  | "result"
  | "avgResult"
  | "perSpectator";
export type SortState = { column: SortColumn; dir: "asc" | "desc" };

export type AnalysisState = { showId: string | null; cuts: Cuts; tab: Dimension; sort: SortState };

/** Key order is the tab order. */
export const DIMENSIONS: Record<Dimension, { label: string; group: (performances: BorderoPerformance[]) => Group[] }> = {
  event: { label: "Evento", group: groupByEvent },
  show: { label: "Espetáculo", group: groupByShow },
  kind: { label: "Tipo", group: groupByKind },
  city: { label: "Cidade", group: groupByCity },
  venue: { label: "Local", group: groupByVenue },
};

export const DIMENSION_KEYS = Object.keys(DIMENSIONS) as Dimension[];

/** Key order is the chip order. */
export const CUT_LABELS: Record<CutKey, string> = {
  year: "Ano",
  event: "Evento",
  kind: "Tipo",
  city: "Cidade",
  venue: "Local",
};

export const CUT_KEYS = Object.keys(CUT_LABELS) as CutKey[];

const CUT_MATCHERS: Record<CutKey, (p: BorderoPerformance) => string> = {
  year: (p) => p.date.slice(0, 4),
  event: eventKey,
  kind: kindKey,
  city: cityKey,
  venue: venueKey,
};

export function isCutKey(value: string): value is CutKey {
  return Object.hasOwn(CUT_LABELS, value);
}

/** Performances of the show (all when null) that match every cut, except `ignore`. */
export function applyCuts(
  performances: BorderoPerformance[],
  showId: string | null,
  cuts: Cuts,
  ignore?: CutKey
): BorderoPerformance[] {
  const active = CUT_KEYS.filter((key) => key !== ignore && cuts[key] !== undefined);
  return performances.filter(
    (p) => (!showId || p.showId === showId) && active.every((key) => CUT_MATCHERS[key](p) === cuts[key])
  );
}

/** Same value removes the cut, another value replaces it. */
export function toggleCut(cuts: Cuts, key: CutKey, value: string): Cuts {
  const next = { ...cuts };
  if (next[key] === value) delete next[key];
  else next[key] = value;
  return next;
}

/** Event keys carry the show id, so an event cut from another show would empty the page. */
export function withShow(state: AnalysisState, showId: string | null): AnalysisState {
  const cuts = { ...state.cuts };
  if (showId && cuts.event !== undefined && !cuts.event.startsWith(`${showId}|`)) delete cuts.event;
  const tab = showId && state.tab === "show" ? "event" : state.tab;
  return { showId, cuts, tab, sort: tab === state.tab ? state.sort : defaultSort(tab) };
}

export function defaultSort(tab: Dimension): SortState {
  return tab === "event" ? { column: "start", dir: "desc" } : { column: "audience", dir: "desc" };
}

/* ---------- URL ---------- */

const CUT_PARAMS: Record<CutKey, string> = { year: "ano", event: "evento", kind: "tipo", city: "cidade", venue: "local" };
const TAB_PARAMS: Record<Dimension, string> = { event: "evento", show: "espetaculo", kind: "tipo", city: "cidade", venue: "local" };
const SORT_PARAMS: Record<SortColumn, string> = {
  label: "nome",
  start: "inicio",
  count: "apres",
  audience: "publico",
  avgAudience: "media",
  boxOffice: "bilheteria",
  fees: "cache",
  result: "resultado",
  avgResult: "por-apres",
  perSpectator: "por-espect",
};

const MAX_CUT_LENGTH = 200;

function findKey<K extends string>(map: Record<K, string>, value: string | null): K | undefined {
  return (Object.keys(map) as K[]).find((key) => map[key] === value);
}

/** `knownShowIds`: when given, a show id outside it (e.g. a deleted show in an old link) is ignored. */
export function parseAnalysisState(params: URLSearchParams, knownShowIds?: ReadonlySet<string>): AnalysisState {
  const rawShowId = params.get("show")?.trim() || null;
  const showId = rawShowId && knownShowIds && !knownShowIds.has(rawShowId) ? null : rawShowId;

  const cuts: Cuts = {};
  for (const key of CUT_KEYS) {
    const value = params.get(CUT_PARAMS[key])?.trim();
    // A blank Tipo/Cidade is a real group ("Sem tipo", "Sem cidade"), so "" is a valid cut
    if (value === undefined || value.length > MAX_CUT_LENGTH) continue;
    if (key === "year" ? !/^\d{4}$/.test(value) : value === "" && key !== "kind" && key !== "city") continue;
    cuts[key] = value;
  }

  let tab = findKey(TAB_PARAMS, params.get("aba")) ?? "event";
  if (showId && tab === "show") tab = "event";

  const [sortParam, dirParam] = (params.get("ordem") ?? "").split(/-(?=asc$)/);
  const column = findKey(SORT_PARAMS, sortParam);
  const sort: SortState = column ? { column, dir: dirParam === "asc" ? "asc" : "desc" } : defaultSort(tab);

  return { showId, cuts, tab, sort };
}

/** Query string without the leading "?"; defaults are left out. */
export function analysisStateToQuery(state: AnalysisState): string {
  const params = new URLSearchParams();
  if (state.showId) params.set("show", state.showId);
  for (const key of CUT_KEYS) {
    const value = state.cuts[key];
    if (value !== undefined) params.set(CUT_PARAMS[key], value);
  }
  if (state.tab !== "event") params.set("aba", TAB_PARAMS[state.tab]);
  const fallback = defaultSort(state.tab);
  if (state.sort.column !== fallback.column || state.sort.dir !== fallback.dir) {
    params.set("ordem", SORT_PARAMS[state.sort.column] + (state.sort.dir === "asc" ? "-asc" : ""));
  }
  return params.toString();
}

/* ---------- "Detalhar por" table ---------- */

/** Fewer performances than this and the average says little: grey row, never the record. */
export const MIN_RELIABLE_COUNT = 3;
export const TABLE_PREVIEW_ROWS = 8;

const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

const SORT_VALUES: Record<Exclude<SortColumn, "label" | "start">, (group: Group) => number> = {
  count: (group) => group.count,
  audience: (group) => group.audience,
  avgAudience: (group) => group.avgAudience,
  boxOffice: (group) => group.boxOffice,
  fees: (group) => group.fees,
  result: (group) => group.result,
  avgResult: (group) => group.avgResult,
  perSpectator: (group) => group.perSpectator,
};

/** New array; ties by label. */
export function sortGroups(groups: Group[], sort: SortState): Group[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const compare = (a: Group, b: Group): number => {
    if (sort.column === "label") return 0;
    if (sort.column === "start") return (a.firstDate ?? "").localeCompare(b.firstDate ?? "");
    return SORT_VALUES[sort.column](a) - SORT_VALUES[sort.column](b);
  };
  return [...groups].sort((a, b) => sign * compare(a, b) || (sort.column === "label" ? sign : 1) * collator.compare(a.label, b.label));
}

/** Same column flips; a new column starts descending (names start A→Z). */
export function nextSort(current: SortState, column: SortColumn): SortState {
  if (current.column === column) return { column, dir: current.dir === "asc" ? "desc" : "asc" };
  return { column, dir: column === "label" ? "asc" : "desc" };
}

export function isSmallSample(group: Group): boolean {
  return group.count < MIN_RELIABLE_COUNT;
}

/** Highest average audience among groups with enough performances; first wins a tie. */
export function recordGroupKey(groups: Group[]): string | null {
  let record: Group | null = null;
  for (const group of groups) {
    if (isSmallSample(group) || group.avgAudience <= 0) continue;
    if (!record || group.avgAudience > record.avgAudience) record = group;
  }
  return record?.key ?? null;
}

/* ---------- chart ---------- */

/** Index of the largest value (first wins a tie); -1 when nothing is above zero. */
export function recordIndex(values: number[]): number {
  let best = -1;
  values.forEach((value, index) => {
    if (value > 0 && (best === -1 || value > values[best])) best = index;
  });
  return best;
}

/** Mean over the periods that had performances; null when none did. */
export function periodAverage(values: number[], counts: number[]): number | null {
  const used = values.filter((_, index) => counts[index] > 0);
  return used.length ? used.reduce((sum, value) => sum + value, 0) / used.length : null;
}

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/** "3,4 mil", "87" (non-breaking spaces, as Intl gives them). */
export function formatCompactNumber(value: number): string {
  return compact.format(Math.round(value));
}

/** "R$ 12 mil", "−R$ 1,2 mil". */
export function formatCompactPrice(value: number): string {
  const text = `R$ ${formatCompactNumber(Math.abs(value))}`;
  return value < 0 ? `−${text}` : text;
}
