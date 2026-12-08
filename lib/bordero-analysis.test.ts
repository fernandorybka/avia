import assert from "node:assert/strict";
import test from "node:test";

import { emptyPerformance, type BorderoPerformance } from "./bordero";
import {
  DIMENSIONS,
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
