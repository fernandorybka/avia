import assert from "node:assert/strict";
import test from "node:test";

import { splitGoals } from "./project-goals";

test("one goal per line, list markers and blank lines dropped", () => {
  const text = "- Realizar 10 apresentações\n• Oficina de teatro\n\n  * Publicar release\n– Contratar intérprete de Libras\n";
  assert.deepEqual(splitGoals(text), [
    "Realizar 10 apresentações",
    "Oficina de teatro",
    "Publicar release",
    "Contratar intérprete de Libras",
  ]);
});

test("numbers, inner hyphens and plain lines are kept", () => {
  assert.deepEqual(splitGoals("10 apresentações gratuitas\nPré-estreia em março\r\nGravar - editar"), [
    "10 apresentações gratuitas",
    "Pré-estreia em março",
    "Gravar - editar",
  ]);
});

test("a single line is a single goal; only markers is nothing", () => {
  assert.deepEqual(splitGoals("Um objetivo"), ["Um objetivo"]);
  assert.deepEqual(splitGoals("-\n•\n   "), []);
  assert.deepEqual(splitGoals("[ ] Revisar contrato\n[x] Assinar"), ["Revisar contrato", "Assinar"]);
});

test("collapsed sections cookie keeps only known keys, in a fixed order", async () => {
  const { parseCollapsedSections, serializeCollapsedSections } = await import("./project-sheet-sections");
  assert.deepEqual(parseCollapsedSections("links.x.dados"), ["dados", "links"]);
  assert.deepEqual(parseCollapsedSections(undefined), []);
  assert.equal(serializeCollapsedSections(["links", "dados"]), "dados.links");
});
