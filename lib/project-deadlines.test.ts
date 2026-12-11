import assert from "node:assert/strict";
import test from "node:test";

import { activeAlerts, daysUntil, deadlineAlert, isIsoDate, projectDeadlines, projectStatus } from "./project-deadlines";

const today = "2026-12-11";
const at = (date: string) => deadlineAlert({ name: "Relatório", date, isEnd: false }, today);

test("daysUntil counts calendar days across months and years", () => {
  assert.equal(daysUntil("2026-12-11", today), 0);
  assert.equal(daysUntil("2027-01-10", today), 30);
  assert.equal(daysUntil("2026-12-04", today), -7);
  assert.equal(daysUntil("2028-03-01", "2028-02-28"), 2); // leap year
});

test("alert levels change at 30, 15, 7, 1 and today", () => {
  assert.equal(at("2027-01-11"), null); // 31 days
  assert.equal(at("2027-01-10")?.level, "soon"); // 30
  assert.equal(at("2026-12-27")?.level, "soon"); // 16
  assert.equal(at("2026-12-26")?.level, "near"); // 15
  assert.equal(at("2026-12-19")?.level, "near"); // 8
  assert.equal(at("2026-12-18")?.level, "close"); // 7
  assert.equal(at("2026-12-13")?.level, "close"); // 2
  assert.equal(at("2026-12-12")?.level, "imminent"); // 1
  assert.equal(at("2026-12-11")?.level, "imminent"); // 0
});

test("alert texts", () => {
  assert.equal(at("2026-12-26")?.text, "Faltam 15 dias para Relatório");
  assert.equal(at("2026-12-12")?.text, "Amanhã: Relatório");
  assert.equal(at("2026-12-11")?.text, "Hoje: Relatório");
  assert.equal(at("2026-12-10")?.text, "Relatório venceu há 1 dia");
  assert.equal(at("2026-12-04")?.text, "Relatório venceu há 7 dias");
});

test("a past deadline is shown for 7 days, then disappears", () => {
  assert.equal(at("2026-12-04")?.level, "past");
  assert.equal(at("2026-12-03"), null);
});

test("activeAlerts: upcoming by date first, then the most recently passed", () => {
  const deadlines = projectDeadlines("2026-12-20", [
    { name: "Passou", date: "2026-12-09" },
    { name: "Longe", date: "2027-06-01" },
    { name: "Perto", date: "2026-12-14" },
    { name: "Passou antes", date: "2026-12-06" },
  ]);
  assert.deepEqual(
    activeAlerts(deadlines, today).map((alert) => alert.name),
    ["Perto", "Fim do projeto", "Passou", "Passou antes"]
  );
});

test("status comes from the end date only", () => {
  assert.equal(projectStatus(null, today), "sem_data");
  assert.equal(projectStatus("2027-02-01", today), "em_andamento");
  assert.equal(projectStatus("2027-01-10", today), "terminando");
  assert.equal(projectStatus("2026-12-11", today), "terminando");
  assert.equal(projectStatus("2026-12-10", today), "encerrado");
});

test("isIsoDate rejects impossible dates and other formats", () => {
  assert.equal(isIsoDate("2026-02-28"), true);
  assert.equal(isIsoDate("2026-02-30"), false);
  assert.equal(isIsoDate("11/12/2026"), false);
  assert.equal(isIsoDate(null), false);
});

test("download filename keeps the original extension and drops unsafe characters", async () => {
  const { downloadFilename, formatFileSize } = await import("./project-files");
  assert.equal(downloadFilename("Termo de execução", "scan 01.PDF"), "Termo de execução.pdf");
  assert.equal(downloadFilename("contrato.pdf", "x.pdf"), "contrato.pdf");
  assert.equal(downloadFilename('a/b:"c"', "x"), "a b c");
  assert.equal(downloadFilename("   ", "x.png"), "arquivo.png");
  assert.equal(formatFileSize(1536 * 1024), "1,5 MB");
});
