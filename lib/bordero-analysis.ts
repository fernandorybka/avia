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

export function parseAnalysisState(params: URLSearchParams): AnalysisState {
  const showId = params.get("show")?.trim() || null;

  const cuts: Cuts = {};
  for (const key of CUT_KEYS) {
    const value = params.get(CUT_PARAMS[key])?.trim();
    if (!value || value.length > MAX_CUT_LENGTH) continue;
    if (key === "year" && !/^\d{4}$/.test(value)) continue;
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
