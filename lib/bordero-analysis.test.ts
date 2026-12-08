import assert from "node:assert/strict";
import test from "node:test";

import { emptyPerformance, totalsOf, type BorderoPerformance, type Group } from "./bordero";
import {
  DIMENSIONS,
  formatCompactNumber,
  formatCompactPrice,
  nextSort,
  periodAverage,
  recordGroupKey,
  recordIndex,
  sortGroups,
  analysisStateToQuery,
  applyCuts,
  defaultSort,
  parseAnalysisState,
  toggleCut,
  withShow,
} from "./bordero-analysis";

function perf(overrides: Partial<BorderoPerformance>): BorderoPerformance {
  return {
    ...emptyPerformance("Deslenhar"),
    id: overrides.id ?? Math.random().toString(36).slice(2),
    showId: "s1",
    createdAt: "2026-01-01T00:00:00.000Z",
    date: "2018-04-28",
    ...overrides,
  };
}

/* ---------- cuts ---------- */

test("applyCuts combines show, year and dimension cuts", () => {
  const ps = [
    perf({ id: "a", date: "2019-03-01", kind: "Festival", city: "Curitiba" }),
    perf({ id: "b", date: "2019-05-01", kind: "Temporada", city: "Curitiba" }),
    perf({ id: "c", date: "2021-05-01", kind: "festival ", city: "Londrina" }),
    perf({ id: "d", date: "2019-06-01", kind: "Festival", showId: "s2" }),
  ];
  assert.deepEqual(applyCuts(ps, "s1", { year: "2019", kind: "festival" }).map((p) => p.id), ["a"]);
  assert.deepEqual(applyCuts(ps, null, { kind: "festival" }).map((p) => p.id), ["a", "c", "d"]);
  assert.deepEqual(applyCuts(ps, "s1", { year: "2019", kind: "festival" }, "year").map((p) => p.id), ["a", "c"]);
});

test("cut keys are the group keys", () => {
  const ps = [perf({ city: "Curitiba", venue: "Guaíra" }), perf({ city: "Londrina", venue: "Guaíra" })];
  const venue = DIMENSIONS.venue.group(ps)[0];
  assert.equal(applyCuts(ps, null, { venue: venue.key }).length, 1);
  const event = DIMENSIONS.event.group([perf({ event: "2018.01" })])[0];
  assert.equal(applyCuts([perf({ event: " 2018.01" }), perf({ event: "2018.01", showId: "s2" })], null, { event: event.key }).length, 1);
});

test("toggleCut adds, replaces and removes", () => {
  assert.deepEqual(toggleCut({}, "kind", "festival"), { kind: "festival" });
  assert.deepEqual(toggleCut({ kind: "festival" }, "kind", "sesc"), { kind: "sesc" });
  assert.deepEqual(toggleCut({ kind: "festival", year: "2019" }, "kind", "festival"), { year: "2019" });
});

test("withShow drops an event cut from another show and leaves the Espetáculo tab", () => {
  const state = { showId: null, cuts: { event: "s1|2018.01", year: "2018" }, tab: "show" as const, sort: defaultSort("show") };
  assert.deepEqual(withShow(state, "s2").cuts, { year: "2018" });
  assert.deepEqual(withShow(state, "s1").cuts, { event: "s1|2018.01", year: "2018" });
  assert.equal(withShow(state, "s1").tab, "event");
  assert.equal(withShow(state, null).tab, "show");
});

/* ---------- URL state ---------- */

test("URL state round-trips and omits defaults", () => {
  const state = {
    showId: "s1",
    cuts: { year: "2019", city: "curitiba" },
    tab: "city" as const,
    sort: { column: "avgAudience" as const, dir: "asc" as const },
  };
  const query = analysisStateToQuery(state);
  assert.equal(query, "show=s1&ano=2019&cidade=curitiba&aba=cidade&ordem=media-asc");
  assert.deepEqual(parseAnalysisState(new URLSearchParams(query)), state);
  assert.equal(analysisStateToQuery({ showId: null, cuts: {}, tab: "event", sort: defaultSort("event") }), "");
});

test("unknown URL values fall back to defaults", () => {
  const state = parseAnalysisState(new URLSearchParams("aba=xpto&ordem=nada&ano=abc"));
  assert.equal(state.tab, "event");
  assert.deepEqual(state.sort, defaultSort("event"));
  assert.deepEqual(state.cuts, {});
});

test("a show in the URL moves the Espetáculo tab to Evento", () => {
  assert.equal(parseAnalysisState(new URLSearchParams("show=s1&aba=espetaculo")).tab, "event");
});

test("default sort: Evento by start, others by audience", () => {
  assert.deepEqual(defaultSort("event"), { column: "start", dir: "desc" });
  assert.deepEqual(defaultSort("city"), { column: "audience", dir: "desc" });
});

/* ---------- sorting, record, chart helpers ---------- */

function g(label: string, overrides: Partial<Group> = {}): Group {
  return { ...totalsOf([]), key: label, label, performances: [], ...overrides };
}

test("sortGroups by average, then flips", () => {
  const groups = [g("A", { avgAudience: 10 }), g("B", { avgAudience: 30 }), g("C", { avgAudience: 20 })];
  assert.deepEqual(sortGroups(groups, { column: "avgAudience", dir: "desc" }).map((x) => x.label), ["B", "C", "A"]);
  assert.deepEqual(sortGroups(groups, { column: "avgAudience", dir: "asc" }).map((x) => x.label), ["A", "C", "B"]);
  assert.deepEqual(groups.map((x) => x.label), ["A", "B", "C"], "does not mutate");
});

test("sortGroups by start uses the first date, ties by label", () => {
  const groups = [g("B", { firstDate: "2019-01-01" }), g("A", { firstDate: "2019-01-01" }), g("C", { firstDate: "2021-05-01" })];
  assert.deepEqual(sortGroups(groups, { column: "start", dir: "desc" }).map((x) => x.label), ["C", "A", "B"]);
  assert.deepEqual(sortGroups(groups, { column: "label", dir: "asc" }).map((x) => x.label), ["A", "B", "C"]);
});

test("nextSort flips the same column and starts a new one descending", () => {
  assert.deepEqual(nextSort({ column: "audience", dir: "desc" }, "audience"), { column: "audience", dir: "asc" });
  assert.deepEqual(nextSort({ column: "audience", dir: "asc" }, "count"), { column: "count", dir: "desc" });
  assert.deepEqual(nextSort({ column: "audience", dir: "desc" }, "label"), { column: "label", dir: "asc" });
});

test("record ignores small samples", () => {
  const groups = [g("Lotado", { count: 1, avgAudience: 500 }), g("Festival", { count: 5, avgAudience: 200 }), g("Sesc", { count: 4, avgAudience: 150 })];
  assert.equal(recordGroupKey(groups), "Festival");
  assert.equal(recordGroupKey([g("X", { count: 2, avgAudience: 90 })]), null);
  assert.equal(recordGroupKey([g("Y", { count: 3, avgAudience: 0 })]), null);
});

test("recordIndex: first max, none when everything is zero or negative", () => {
  assert.equal(recordIndex([3, 9, 9, 1]), 1);
  assert.equal(recordIndex([0, 0]), -1);
  assert.equal(recordIndex([-5, -1]), -1);
  assert.equal(recordIndex([]), -1);
});

test("periodAverage skips empty periods and is null without data", () => {
  assert.equal(periodAverage([100, 0, 300], [2, 0, 4]), 200);
  assert.equal(periodAverage([0, 0], [0, 0]), null);
});

test("compact formats", () => {
  assert.equal(formatCompactNumber(3412), "3,4\u00a0mil");
  assert.equal(formatCompactNumber(87.4), "87");
  assert.equal(formatCompactPrice(12000), "R$\u00a012\u00a0mil");
  assert.equal(formatCompactPrice(-1200), "\u2212R$\u00a01,2\u00a0mil");
});

/* ---------- final review fixes ---------- */

test("a cut by a blank Tipo/Cidade survives the URL", () => {
  const state = { showId: null, cuts: { kind: "", city: "" }, tab: "kind" as const, sort: defaultSort("kind") };
  assert.deepEqual(parseAnalysisState(new URLSearchParams(analysisStateToQuery(state))), state);
  assert.deepEqual(parseAnalysisState(new URLSearchParams("ano=")).cuts, {}, "a blank year is still ignored");
});

test("a show id that no longer exists is ignored", () => {
  assert.equal(parseAnalysisState(new URLSearchParams("show=gone"), new Set(["s1"])).showId, null);
  assert.equal(parseAnalysisState(new URLSearchParams("show=s1"), new Set(["s1"])).showId, "s1");
});
