import assert from "node:assert/strict";
import test from "node:test";

import {
  audienceOf,
  boxOfficeOf,
  emptyPerformance,
  groupByEvent,
  groupByYear,
  numberPerformances,
  parseBorderoPaste,
  parseDateBR,
  parseSheetAmount,
  parseSheetCount,
  parseTsv,
  performanceIdentity,
  performancesToCsv,
  performancesToMarkdown,
  resultOf,
  suggestions,
  totalsOf,
  type BorderoPerformance,
  type PerformanceInput,
} from "./bordero";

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

const HEADER =
  "Espetáculo\t#\tData\tHorário\tCidade\tLocal\tTipo\tEvento\tCondições\tFranca\tPQP\tInteiras\tMeias\tConvites\tValor Inteira\tValor Meia\tTotal Público\tReceita Bilheteria\tValor Espaço\tGastos \tCachê\tReceita\tSeguidores face";

/* ---------- formulas, checked against rows of the real spreadsheet ---------- */

test("ticket sales: 1 inteira × 20 + 13 meias × 10 = 150, público 15", () => {
  const p = { ...emptyPerformance(), fullCount: 1, fullPrice: 20, halfCount: 13, halfPrice: 10, guestCount: 1 };
  assert.equal(audienceOf(p), 15);
  assert.equal(boxOfficeOf(p), 150);
  assert.equal(resultOf(p), 150);
});

test("result = bilheteria − espaço − gastos + cachê", () => {
  const p = { ...emptyPerformance(), pqpAmount: 578, pqpCount: 52, venueShare: 173.4, expenses: 10 };
  assert.equal(resultOf(p), 394.6);
  assert.equal(resultOf({ ...emptyPerformance(), freeCount: 37, fee: 3000 }), 3000);
});

test("totals match the spreadsheet's Totais tab for Deslenhar 2018.01", () => {
  const rows = [
    perf({ guestCount: 65 }),
    perf({ guestCount: 68 }),
    perf({ halfCount: 3, guestCount: 3, fullPrice: 20, halfPrice: 10 }),
    perf({ fullCount: 1, halfCount: 13, guestCount: 1, fullPrice: 20, halfPrice: 10 }),
    perf({ fullCount: 1, halfCount: 3, guestCount: 5, fullPrice: 20, halfPrice: 10 }),
  ];
  const totals = totalsOf(rows);
  assert.equal(totals.count, 5);
  assert.equal(totals.audience, 163);
  assert.equal(totals.boxOffice, 230);
  assert.equal(totals.perSpectator, 1.41);
  assert.equal(Math.round(totals.avgAudience), 33);
});

test("totals of nothing are zero, not NaN", () => {
  const totals = totalsOf([]);
  assert.equal(totals.avgAudience, 0);
  assert.equal(totals.perSpectator, 0);
  assert.equal(totals.firstDate, null);
});

test("groupByEvent keeps events apart per show and ignores case/space differences", () => {
  const groups = groupByEvent([
    perf({ event: "2018.01", date: "2018-05-05" }),
    perf({ event: "2018.01 ", date: "2018-04-28" }),
    perf({ event: "Transborda 2018", date: "2018-09-16", fee: 3000 }),
    perf({ event: "2018.01", showId: "s2", showName: "Outro" }),
  ]);
  assert.deepEqual(
    groups.map((g) => [g.label, g.sublabel, g.count]),
    [
      ["2018.01", "Deslenhar", 2],
      ["2018.01", "Outro", 1],
      ["Transborda 2018", "Deslenhar", 1],
    ]
  );
  assert.equal(groups[0].firstDate, "2018-04-28");
});

test("groupByYear orders by date", () => {
  const groups = groupByYear([perf({ date: "2021-01-20" }), perf({ date: "2018-04-28" })]);
  assert.deepEqual(groups.map((g) => g.label), ["2018", "2021"]);
});

test("numberPerformances counts per show in date order", () => {
  const a = perf({ id: "a", date: "2018-05-05" });
  const b = perf({ id: "b", date: "2018-04-28" });
  const c = perf({ id: "c", showId: "s2", date: "2017-01-01" });
  const numbers = numberPerformances([a, b, c]);
  assert.equal(numbers.get("b"), 1);
  assert.equal(numbers.get("a"), 2);
  assert.equal(numbers.get("c"), 1);
});

test("suggestions dedupe ignoring case, most used first", () => {
  assert.deepEqual(suggestions(["Recife", "recife ", "Olinda", "", "Recife"]), ["Recife", "Olinda"]);
});

test("performanceIdentity ignores case and spaces in time", () => {
  const base = { showName: "Deslenhar", date: "2018-04-28", time: "18h", venue: "Centro Cultural Correios" };
  assert.equal(
    performanceIdentity(base),
    performanceIdentity({ ...base, showName: "deslenhar ", time: "18 h", venue: "centro cultural correios" })
  );
});

/* ---------- pasted cells ---------- */

test("parseTsv handles quoted cells with tabs and newlines", () => {
  assert.deepEqual(parseTsv('a\t"b\tc"\n"multi\nline"\t"say ""hi"""\r\n'), [
    ["a", "b\tc"],
    ["multi\nline", 'say "hi"'],
  ]);
});

test("parseDateBR", () => {
  assert.equal(parseDateBR("28/04/2018"), "2018-04-28");
  assert.equal(parseDateBR("5/5/18"), "2018-05-05");
  assert.equal(parseDateBR("2018-04-28"), "2018-04-28");
  assert.equal(parseDateBR("31/02/2018"), null);
  assert.equal(parseDateBR("ontem"), null);
});

test("parseSheetAmount reads pt-BR and en-US formats", () => {
  assert.equal(parseSheetAmount("147.35"), 147.35);
  assert.equal(parseSheetAmount("147,35"), 147.35);
  assert.equal(parseSheetAmount("R$ 1.234,56"), 1234.56);
  assert.equal(parseSheetAmount("R$ 140,899.45"), 140899.45);
  assert.equal(parseSheetAmount("1.000"), 1000);
  assert.equal(parseSheetAmount(""), 0);
  assert.equal(parseSheetAmount("-5"), null);
  assert.equal(parseSheetAmount("abc"), null);
});

test("parseSheetCount", () => {
  assert.equal(parseSheetCount("65"), 65);
  assert.equal(parseSheetCount(""), 0);
  assert.equal(parseSheetCount("1.234"), 1234);
  assert.equal(parseSheetCount("2.5"), null);
});

test("imports rows of the real spreadsheet", () => {
  const paste = [
    HEADER,
    "Deslenhar\t1\t28/04/2018\t18h\tRecife\tCentro Cultural Correios\tTemporada\t2018.01\tGratuito por contrapartida\t0\t0\t0\t0\t65\t0\t0\t65\t0\t0\t0\t0\t0\t90",
    "Deslenhar\t6\t09/07/2018\t19h\tVila De Nazaré\tEsperantivo\tFestival\tFestival da Primavera\tPague quanto puder\t0\t180\t0\t0\t0\t0\t0\t46\t180\t0\t0\t0\t180\t160",
    "",
  ].join("\n");
  const parsed = parseBorderoPaste(paste);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.warnings, []);
  assert.equal(parsed.rows.length, 2);

  const [first, second] = parsed.rows;
  assert.equal(first.line, 2);
  assert.equal(first.guestCount, 65);
  assert.equal(first.notes, "Seguidores face: 90");
  assert.equal(second.pqpCount, 46, "PQP payers = total público − counted tickets");
  assert.equal(second.pqpAmount, 180);
  assert.equal(audienceOf(second), 46);
});

test("warns when the sheet's Receita differs from the formula (inconsistent Gastos)", () => {
  const paste = [
    HEADER,
    "Deslenhar\t24\t18/09/2019\t19h\tRecife\tMAMAM\tFestival\tTransborda Usina 2019\tGratuito\t37\t0\t0\t0\t0\t0\t0\t37\t0\t0\t30\t3000\t3000\t",
  ].join("\n");
  const parsed = parseBorderoPaste(paste);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.warnings.length, 1);
  assert.match(parsed.warnings[0].message, /receita na planilha 3000\.00, calculada 2970\.00/);
});

test("reports bad rows with their line number and keeps going", () => {
  const paste = [HEADER, "Deslenhar\t1\t32/13/2018", "\tx\t28/04/2018", "Deslenhar\t\t28/04/2018\t\t\t\t\t\t\tdois"].join("\n");
  const parsed = parseBorderoPaste(paste);
  assert.equal(parsed.rows.length, 0);
  assert.deepEqual(
    parsed.errors.map((e) => e.line),
    [2, 3, 4]
  );
  assert.match(parsed.errors[0].message, /data inválida/);
  assert.match(parsed.errors[1].message, /sem espetáculo/);
  assert.match(parsed.errors[2].message, /Franca inválido/);
});

test("refuses a paste without the header", () => {
  const parsed = parseBorderoPaste("Deslenhar\t1\t28/04/2018");
  assert.equal(parsed.rows.length, 0);
  assert.match(parsed.errors[0].message, /cabeçalho/);
});

test("CSV export uses the spreadsheet's columns and pt-BR decimals", () => {
  const csv = performancesToCsv([perf({ pqpAmount: 147.35, pqpCount: 18, conditions: 'a; "b"' })]);
  const [header, row] = csv.split("\n");
  assert.match(header, /^Espetáculo;#;Data;/);
  assert.match(row, /^Deslenhar;1;28\/04\/2018;/);
  assert.match(row, /;147,35;/);
  assert.match(row, /"a; ""b"""/);
});

// Type-level check: the form input shape stays in sync with the schema
const _typed: PerformanceInput = emptyPerformance();
void _typed;

test("Markdown export: one table per year, money only with values on, pipes escaped", () => {
  const rows = [
    perf({ id: "b", date: "2019-05-31", pqpAmount: 373, pqpCount: 43, venueShare: 111.9, event: "2019.01", conditions: "x" }),
    perf({ id: "a", date: "2018-04-28", guestCount: 65, venue: "Correios | Recife" }),
  ];
  const withValues = performancesToMarkdown(rows, { values: true, byYear: true, subtitle: "Filtro: todos" });
  assert.match(withValues, /^# Borderô\n\nFiltro: todos\n/);
  assert.ok(withValues.indexOf("## 2019") < withValues.indexOf("## 2018"), "keeps the given order");
  assert.match(withValues, /\| Público \| Bilheteria \| Espaço \| Gastos \| Cachê \| Resultado \|/);
  assert.match(withValues, /Correios \\\| Recife/);
  assert.match(withValues, /## Total\n\n2 apresentações · 108 pessoas \(média 54\) · bilheteria R\$ 373,00/);

  const withoutValues = performancesToMarkdown(rows, { values: false, byYear: false });
  assert.doesNotMatch(withoutValues, /R\$|Bilheteria|## 2019/);
  assert.match(withoutValues, /\| 2 \| 31\/05\/2019 \|/);
});
