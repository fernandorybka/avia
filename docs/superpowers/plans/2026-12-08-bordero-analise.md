# Borderô · Análise (recorte + "Detalhar por") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the stack of tables below the chart in `/bordero/analise` with a page-wide "recorte" (cuts) and a single tabbed, sortable "Detalhar por" table; add average line, record color and value labels to the chart, and a Markdown export of the current cut.

**Architecture:** All filtering, sorting and URL (de)serialization live in a new pure module `lib/bordero-analysis.ts`, tested with `node:test`. The UI is split into focused client components under `components/bordero/analysis/`, orchestrated by `BorderoAnalysis.tsx`, which keeps its whole state in the URL (`useSearchParams` + `router.replace`, same pattern as `components/projects/PaymentTimeline.tsx:25-53`).

**Tech Stack:** Next.js 16 (App Router, client components), React 19, Tailwind 4, `node:test` via `tsx` (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-08-bordero-analise-design.md` (mockup: `.superpowers/brainstorm/58744-1796751339/content/analise-v4.html`)

## Global Constraints

- No comparisons or ready-made interpretations: no highlight cards, no "+X% vs média", no green/red above/below, no "novo" tags.
- The 6 indicator tiles stay exactly as today (`StatTile` in `BorderoAnalysis.tsx`); they only start reflecting show + cuts.
- `ShowFilter` stays above the cut bar, unchanged.
- Sorting only through table headers; no sort controls outside the table.
- Purple ("record") is used only for records, via a new theme token `--record`.
- Small sample = fewer than **3** performances (`MIN_RELIABLE_COUNT = 3`).
- Table shows the first **8** rows, then "ver todos (N)" / "mostrar só os 8 primeiros".
- No database or formula (`lib/bordero.ts` totals) changes.
- UI copy is Portuguese, code identifiers English (project convention).
- Before using a Next.js API, check `node_modules/next/dist/docs/` (AGENTS.md).

## Review Focus

1. **Stale or hand-edited URL** (unknown `aba`, unknown `ordem`, cut value that matches nothing, deleted show id): page must not crash; unknown values are ignored, a cut that matches nothing shows its chip (with the raw value) and an empty state, so it can be removed. Tested in Task 1.
2. **Cut that leaves zero performances**: tiles show zeros (no `NaN`), chart has no bars/line/record, table shows "Nenhuma apresentação neste recorte." with a "limpar recorte" button. Tested in Task 2 (`recordIndex`, `periodAverage` on empty/zero input); UI in Task 5.
3. **Changing the show with an Evento cut active**: event keys embed the show id, so the cut would silently empty the page; `withShow` drops an event cut that belongs to another show. Tested in Task 1.
4. **Negative values in the chart (metric Resultado)**: bars clamp at 0 as today; record only when the max is > 0; average line hidden when the average is ≤ 0. Tested in Task 2.
5. **Show selected while `aba=espetaculo`**: tab falls back to `evento`. Tested in Task 1.

---

## File Structure

- Create `lib/bordero-analysis.ts` — dimensions, cuts, URL state, sorting, record/sample rules, chart helpers, compact formatting. Pure.
- Create `lib/bordero-analysis.test.ts`.
- Modify `lib/bordero.ts:206-236` — export the key functions used by the `groupBy*` functions so cuts match groups exactly.
- Create `lib/download.ts` — `downloadText` (moved from `components/bordero/PerformanceList.tsx:34-42`).
- Modify `components/bordero/PerformanceList.tsx` — use `downloadText`.
- Modify `app/globals.css` — `--record` token (light + dark) and `--color-record` in `@theme inline`.
- Create `components/bordero/analysis/TimeChart.tsx` — chart (moved out of `BorderoAnalysis.tsx`, plus new behavior).
- Create `components/bordero/analysis/CutBar.tsx` — sticky cut bar + export button.
- Create `components/bordero/analysis/Breakdown.tsx` — "Detalhar por" tabs + table.
- Modify `components/bordero/BorderoAnalysis.tsx` — orchestration and URL state; keeps `StatTile`; drops `GroupTable`.

---

### Task 1: Cuts, dimensions and URL state

**Files:**
- Modify: `lib/bordero.ts:206-236`
- Create: `lib/bordero-analysis.ts`
- Test: `lib/bordero-analysis.test.ts`

**Interfaces:**
- Consumes: `BorderoPerformance`, `Group`, `groupByEvent/Show/Kind/City/Venue` from `lib/bordero.ts`.
- Produces (in `lib/bordero.ts`): `eventKey(p)`, `kindKey(p)`, `cityKey(p)`, `venueKey(p)`: `(p: BorderoPerformance) => string` — exactly the keys the `groupBy*` functions already use (`${showId}|fold(event)`, `fold(kind)`, `fold(city)`, `${fold(city)}|${fold(venue)}`); the `groupBy*` functions switch to them.
- Produces (in `lib/bordero-analysis.ts`):
  - `type Dimension = "event" | "show" | "kind" | "city" | "venue"`
  - `type CutKey = "year" | "event" | "kind" | "city" | "venue"`
  - `type Cuts = Partial<Record<CutKey, string>>`
  - `type SortColumn = "label" | "start" | "count" | "audience" | "avgAudience" | "boxOffice" | "fees" | "result" | "avgResult" | "perSpectator"`
  - `type SortState = { column: SortColumn; dir: "asc" | "desc" }`
  - `type AnalysisState = { showId: string | null; cuts: Cuts; tab: Dimension; sort: SortState }`
  - `const DIMENSIONS: Record<Dimension, { label: string; group: (ps: BorderoPerformance[]) => Group[] }>` — labels "Evento", "Espetáculo", "Tipo", "Cidade", "Local"; order of keys = tab order.
  - `const CUT_LABELS: Record<CutKey, string>` — "Ano", "Evento", "Tipo", "Cidade", "Local".
  - `applyCuts(ps: BorderoPerformance[], showId: string | null, cuts: Cuts, ignore?: CutKey): BorderoPerformance[]` — year matches `p.date.slice(0, 4)`; other keys via the key functions above.
  - `toggleCut(cuts: Cuts, key: CutKey, value: string): Cuts` — same value removes, other value replaces.
  - `withShow(state: AnalysisState, showId: string | null): AnalysisState` — drops `cuts.event` when it does not start with `${showId}|` (and keeps it when `showId` is null); moves `tab` from `"show"` to `"event"` when a show is set.
  - `defaultSort(tab: Dimension): SortState` — `event` → `{ column: "start", dir: "desc" }`; others → `{ column: "audience", dir: "desc" }`.
  - `parseAnalysisState(params: URLSearchParams): AnalysisState`
  - `analysisStateToQuery(state: AnalysisState): string` — omits defaults (no `aba` for `event`, no `ordem` when equal to `defaultSort(tab)`).
  - URL names, in this output order: `show`, `ano`, `evento`, `tipo`, `cidade`, `local`, `aba` (`evento|espetaculo|tipo|cidade|local`), `ordem` (`<column>` for desc, `<column>-asc` for asc; columns spelled `nome|inicio|apres|publico|media|bilheteria|cache|resultado|por-apres|por-espect`).

- [ ] **Step 1: Write the failing tests** in `lib/bordero-analysis.test.ts` (reuse the `perf()` helper shape from `lib/bordero.test.ts:22-31`):

```ts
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
});

test("URL state round-trips and omits defaults", () => {
  const state = { showId: "s1", cuts: { year: "2019", city: "curitiba" }, tab: "city" as const, sort: { column: "avgAudience" as const, dir: "asc" as const } };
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
```

- [ ] **Step 2: Run and see them fail**

Run: `npx tsx --test lib/bordero-analysis.test.ts`
Expected: FAIL (module `./bordero-analysis` not found).

- [ ] **Step 3: Export the key functions from `lib/bordero.ts`** and make `groupByEvent/Kind/City/Venue` use them. `ano` must match `/^\d{4}$/` to be accepted; other cut values are accepted as given (trimmed, max 200 chars).

- [ ] **Step 4: Implement `lib/bordero-analysis.ts`** with the interfaces above.

- [ ] **Step 5: Run all tests**

Run: `npm test`
Expected: all pass, including the existing `lib/bordero.test.ts` (grouping unchanged).

- [ ] **Step 6: Commit**

```bash
git add lib/bordero.ts lib/bordero-analysis.ts lib/bordero-analysis.test.ts
git commit -m "feat(bordero): cuts and URL state for the analysis"
```

### Task 2: Sorting, record, small sample and chart helpers

**Files:**
- Modify: `lib/bordero-analysis.ts`
- Test: `lib/bordero-analysis.test.ts`

**Interfaces:**
- Consumes: `SortState`, `SortColumn` (Task 1), `Group` (`lib/bordero.ts`).
- Produces:
  - `const MIN_RELIABLE_COUNT = 3`, `const TABLE_PREVIEW_ROWS = 8`
  - `sortGroups(groups: Group[], sort: SortState): Group[]` — new array; `start` sorts by `firstDate`; `label` with `localeCompare("pt-BR")`; ties broken by label asc.
  - `nextSort(current: SortState, column: SortColumn): SortState` — same column flips `dir`; new column starts `desc` (except `label`, which starts `asc`).
  - `isSmallSample(group: Group): boolean` — `count < MIN_RELIABLE_COUNT`.
  - `recordGroupKey(groups: Group[]): string | null` — highest `avgAudience` among non-small groups; `null` if none or if the max is 0; ties → first in the given order.
  - `recordIndex(values: number[]): number` — index of the max value, `-1` when the max is ≤ 0 or the list is empty; ties → first.
  - `periodAverage(values: number[], counts: number[]): number | null` — mean of `values[i]` where `counts[i] > 0`; `null` when no period has performances.
  - `formatCompactNumber(value: number): string` — `Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 })` on the rounded value.
  - `formatCompactPrice(value: number): string` — `"R$ " + formatCompactNumber(value)`; negatives as `"−R$ 1,2 mil"` (Unicode minus).

- [ ] **Step 1: Write the failing tests**

```ts
test("sortGroups by average, then flips", () => {
  const groups = [g("A", { avgAudience: 10 }), g("B", { avgAudience: 30 }), g("C", { avgAudience: 20 })];
  assert.deepEqual(sortGroups(groups, { column: "avgAudience", dir: "desc" }).map((x) => x.label), ["B", "C", "A"]);
  assert.deepEqual(sortGroups(groups, { column: "avgAudience", dir: "asc" }).map((x) => x.label), ["A", "C", "B"]);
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
  assert.equal(formatCompactNumber(3412), "3,4 mil");
  assert.equal(formatCompactNumber(87), "87");
  assert.equal(formatCompactPrice(12000), "R$ 12 mil");
  assert.equal(formatCompactPrice(-1200), "−R$ 1,2 mil");
});
```

(`g(label, overrides)` builds a `Group` from `totalsOf([])` with `key = label`.) Check the exact `Intl` output on this Node once (`node -e 'console.log(new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(3412))'`) and use what it prints, including any non-breaking space, in the assertions.

- [ ] **Step 2: Run and see them fail** — `npx tsx --test lib/bordero-analysis.test.ts` → FAIL (not exported).
- [ ] **Step 3: Implement** the functions above.
- [ ] **Step 4: Run** `npm test` → all pass.
- [ ] **Step 5: Commit** — `git commit -m "feat(bordero): sorting and record rules for the analysis"`

### Task 3: Record color and the new chart

**Files:**
- Modify: `app/globals.css`
- Create: `components/bordero/analysis/TimeChart.tsx`
- Modify: `components/bordero/BorderoAnalysis.tsx` (remove `TimeChart`, `Segmented`, `GRANULARITIES`, `METRICS`, `fillPeriods`, `emptyGroup`, `MONTHS` from it; import the new component)

**Interfaces:**
- Consumes: `recordIndex`, `periodAverage`, `formatCompactNumber`, `formatCompactPrice` (Task 2).
- Produces: `TimeChart({ performances, selectedYear, onSelectYear }: { performances: BorderoPerformance[]; selectedYear: string | null; onSelectYear: (year: string) => void })`. `performances` is already filtered by show and every cut **except year** (`applyCuts(..., "year")`).

- [ ] **Step 1: Add the token.** `--record: oklch(0.55 0.15 300)` in `:root`, `--record: oklch(0.72 0.14 300)` in `.dark`, and `--color-record: var(--record)` in `@theme inline` (so `bg-record`, `text-record` work).
- [ ] **Step 2: Move the chart** into `TimeChart.tsx` keeping today's metrics, granularities, tooltip and ticks unchanged, then add:
  - **Average line:** `periodAverage(values, counts)`; when non-null and > 0, a dashed horizontal line (`border-t-2 border-dashed border-foreground/35`) at `avg / max` height with label `média {compact}` at the right. Not interactive (`pointer-events-none`).
  - **Record:** the bar at `recordIndex(values)` uses `bg-record`; its label is bold `text-record` with `★ ` prefix.
  - **Value labels:** in `year` granularity every non-empty bar shows `formatCompactNumber`/`formatCompactPrice` (by metric) just above the bar, `text-[11px] tabular-nums text-muted-foreground`; in `month`/`performance` only the record bar shows it. Leave ~24px of top padding in the plot so labels don't clip.
  - **Click:** in `year` and `month`, clicking (or Enter/Space on the focused bar) calls `onSelectYear(group.key.slice(0, 4))`; in `performance`, no click.
  - **Selection:** when `selectedYear` is set, bars of other years get `opacity-25`, bars of that year keep full opacity, and in `year` granularity the selected bar's label is `font-bold text-foreground`.
- [ ] **Step 3: Verify types and lint** — `npx tsc --noEmit && npm run lint` → no errors.
- [ ] **Step 4: Check in the browser** — `npm run dev`, open `/bordero/analise` as an admin: values above year bars, record purple with ★, dashed average line; switching to Mês shows only the record value; metric Resultado with negative years shows no line below zero and no crash.
- [ ] **Step 5: Commit** — `git commit -m "feat(bordero): average line, record and values in the analysis chart"`

### Task 4: "Detalhar por" table

**Files:**
- Create: `components/bordero/analysis/Breakdown.tsx`

**Interfaces:**
- Consumes: `DIMENSIONS`, `Dimension`, `SortState`, `SortColumn`, `sortGroups`, `nextSort`, `recordGroupKey`, `isSmallSample`, `TABLE_PREVIEW_ROWS` (Tasks 1–2); `formatAudience`, `formatDateBR` (`lib/bordero.ts`); `formatPrice` (`lib/money.ts`).
- Produces: `Breakdown({ performances, tabs, tab, sort, selectedKey, onTabChange, onSortChange, onSelect, onClearCuts }: { performances: BorderoPerformance[]; tabs: Dimension[]; tab: Dimension; sort: SortState; selectedKey: string | null; onTabChange: (tab: Dimension) => void; onSortChange: (sort: SortState) => void; onSelect: (key: string) => void; onClearCuts: () => void })`.

- [ ] **Step 1: Build the component** (mockup v4, section "Detalhar por"):
  - Heading "Detalhar por" and, on the right, a toggle button "+ colunas de dinheiro" / "− colunas de dinheiro" (local state, starts hidden).
  - Tabs (`role="tablist"`, horizontal scroll on mobile), each with the number of groups in `performances` for that dimension as a small pill; active tab has a `border-primary` underline.
  - Columns: name (label + the group's `sublabel` on a second line for Evento and Local), Apres., Público (number + 110px track with a `bg-primary` fill proportional to the largest audience in the tab), Média. Money columns: Início (only Evento and Espetáculo), Bilheteria, Cachê, Resultado, Por apres., R$/espect.
  - Each sortable header is a `<button>` inside `<th aria-sort=…>`; the active one shows ▾ (desc) or ▴ (asc); click → `onSortChange(nextSort(sort, column))`.
  - Rows: first `TABLE_PREVIEW_ROWS` of `sortGroups(...)`, footer "N de M" and "ver todos (M)" / "mostrar só os 8 primeiros" (local state, reset when `tab` changes).
  - Record row (`recordGroupKey` over all rows of the tab): `shadow-[inset_3px_0_0_var(--record)]` on the first cell and a pill "recorde" (`text-record bg-record/12`).
  - Small-sample rows (`isSmallSample`): cells `text-muted-foreground`, name not bold. Legend under the table: "linha cinza: 1–2 apresentações, média pouco confiável".
  - Click/Enter on a row → `onSelect(group.key)`; the row whose key equals `selectedKey` shows a leading "●" and `bg-primary/10`.
  - Negative Resultado cells in `text-destructive`.
  - Empty `performances`: instead of the table, "Nenhuma apresentação neste recorte." and a button "limpar recorte" → `onClearCuts()`.
- [ ] **Step 2: Verify** — `npx tsc --noEmit && npm run lint` → no errors.
- [ ] **Step 3: Commit** — `git commit -m "feat(bordero): Detalhar por table"`

### Task 5: Cut bar, export and wiring

**Files:**
- Create: `lib/download.ts`
- Modify: `components/bordero/PerformanceList.tsx:34-45` (use `downloadText`)
- Create: `components/bordero/analysis/CutBar.tsx`
- Modify: `components/bordero/BorderoAnalysis.tsx`

**Interfaces:**
- Consumes: everything from Tasks 1–4; `performancesToMarkdown` (`lib/bordero.ts`).
- Produces:
  - `downloadText(content: string, type: string, filename: string): void` in `lib/download.ts`.
  - `CutBar({ cuts, labels, onRemove, onClear, onExport }: { cuts: Cuts; labels: Partial<Record<CutKey, string>>; onRemove: (key: CutKey) => void; onClear: () => void; onExport: () => void })`.

- [ ] **Step 1: Extract `downloadText`** and make `PerformanceList` call `downloadText(content, type, \`bordero-${date}.${extension}\`)`; behavior unchanged.
- [ ] **Step 2: Build `CutBar`**: `sticky top-0 z-10` with a translucent `bg-background/90 backdrop-blur` and bottom border. Left: "RECORTE" label; with no cuts, the muted text "clique numa barra ou numa linha para recortar"; otherwise one chip per cut in `CUT_LABELS` order: `{CUT_LABELS[key]} {labels[key] ?? cuts[key]}` with an `×` button (`aria-label="Tirar recorte {label}"`), chip style `border-primary bg-primary/15 rounded-full`, then "limpar". Right: button "Exportar recorte (.md)".
- [ ] **Step 3: Wire `BorderoAnalysis`**:
  - State = `parseAnalysisState(useSearchParams())`; every change goes through `analysisStateToQuery` + `router.replace(path, { scroll: false })` (pattern of `PaymentTimeline.tsx:47-53`).
  - Layout: `ShowFilter` (its `onChange` → `withShow`), `CutBar`, the 6 `StatTile`s as today over `applyCuts(all)`, `TimeChart` over `applyCuts(..., "year")` with `selectedYear = cuts.year ?? null` and `onSelectYear` → `toggleCut(cuts, "year", year)`, `Breakdown` over `applyCuts(all)`.
  - Tabs: all dimensions, minus `show` when a show is selected. `onTabChange` sets `tab` and `sort = defaultSort(tab)`. `selectedKey = cuts[tab]` (for `show`: `showId`). `onSelect` in tab `show` → `withShow(state, key)`; otherwise `toggleCut(cuts, tab, key)`.
  - Chip labels: the label of the matching group in `DIMENSIONS[key].group(all performances of the show)` (year: the year itself); missing → raw value.
  - Export: `performancesToMarkdown(applyCuts(...), { values: true, byYear: true, subtitle })`, subtitle `Gerado em {data}. Recorte: {Espetáculo: X · Ano: 2019 · Tipo: Festival}.` or `… Todas as apresentações.`; file `bordero-analise-{YYYY-MM-DD}.md`.
  - Remove `GroupTable` and the `byCount` sort.
- [ ] **Step 4: Verify** — `npm test && npx tsc --noEmit && npm run lint` → all pass.
- [ ] **Step 5: Check in the browser** (`npm run dev`, `/bordero/analise`), each item from the Review Focus:
  - Click a year bar → chip "Ano 2019", tiles and table change, other years dim; click again → chip gone.
  - Tab Tipo → click a row → chip; tab Cidade → rows are within that cut; reload → same screen.
  - Pick a show with an Evento cut from another show → the cut disappears; Espetáculo tab hidden.
  - URL `?aba=xpto&ordem=nada&cidade=nao-existe` → page loads; chip "Cidade nao-existe"; empty state with "limpar recorte".
  - Header click sorts; second click inverts; "ver todos" works; money columns toggle.
  - "Exportar recorte (.md)" downloads a file whose subtitle lists the cuts.
  - Dark mode: purple and the dashed line are readable.
- [ ] **Step 6: Commit** — `git commit -m "feat(bordero): page-wide cuts and export in the analysis"`
