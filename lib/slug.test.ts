import assert from "node:assert/strict";
import test from "node:test";

import { isProjectSlug, isUuid, projectSlugAfterRename, slugify, uniqueProjectSlug } from "./slug";

test("slugify drops accents, punctuation and repeated separators", () => {
  assert.equal(slugify("Festival de Inverno 2026!"), "festival-de-inverno-2026");
  assert.equal(slugify("  Orçamento — Ação/Cultural  "), "orcamento-acao-cultural");
  assert.equal(slugify("!!!"), "");
});

test("slugify cuts long names without leaving a trailing dash", () => {
  assert.equal(slugify("abc def", 4), "abc");
});

test("project slugs are numbered when taken", () => {
  assert.equal(uniqueProjectSlug("Festival", []), "festival");
  assert.equal(uniqueProjectSlug("Festival", ["festival"]), "festival-2");
  assert.equal(uniqueProjectSlug("Festival", ["festival", "festival-2"]), "festival-3");
});

test("project slugs never clash with routes nor look like ids", () => {
  assert.equal(uniqueProjectSlug("Tipos", []), "tipos-projeto");
  assert.equal(uniqueProjectSlug("???", []), "projeto");
  const id = "9c5da7ed-a4df-4718-9d0c-2538e2952489";
  assert.equal(isUuid(id), true);
  assert.equal(isUuid(uniqueProjectSlug(id, [])), false);
});

test("renaming keeps the slug while the name gives the same one", () => {
  assert.equal(projectSlugAfterRename("FESTIVAL!", "festival", []), "festival");
  assert.equal(projectSlugAfterRename("Festival", "festival-2", ["festival"]), "festival-2");
  assert.equal(projectSlugAfterRename("Mostra", "festival", ["mostra"]), "mostra-2");
  assert.equal(projectSlugAfterRename("Festival 2026", "festival-2026", []), "festival-2026");
  // "-2026" could be a namesake number: kept, harmless
  assert.equal(projectSlugAfterRename("Festival", "festival-2026", []), "festival-2026");
});

test("project slugs are checked by shape", () => {
  assert.equal(isProjectSlug("festival-2"), true);
  assert.equal(isProjectSlug("Festival"), false);
  assert.equal(isProjectSlug("a/b"), false);
  assert.equal(isProjectSlug(""), false);
});
