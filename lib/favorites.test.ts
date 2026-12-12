import assert from "node:assert/strict";
import test from "node:test";

import {
  isFavoriteKind,
  isValidTargetId,
  parseProjectTemplateTargetId,
  projectTemplateTargetId,
  sortFavorites,
  type ResolvedFavorite,
} from "./favorites";

test("only known kinds are accepted", () => {
  assert.equal(isFavoriteKind("template"), true);
  assert.equal(isFavoriteKind("project"), true);
  assert.equal(isFavoriteKind("cadastro"), false);
  assert.equal(isFavoriteKind(42), false);
});

test("target ids must be non-empty and short", () => {
  assert.equal(isValidTargetId("9c5da7ed-a4df-4718-9d0c-2538e2952489"), true);
  assert.equal(isValidTargetId(""), false);
  assert.equal(isValidTargetId("x".repeat(129)), false);
  assert.equal(isValidTargetId(null), false);
});

test("most recently favorited comes first", () => {
  const item = (title: string, iso: string): ResolvedFavorite => ({
    kind: "template",
    targetId: title,
    title,
    href: `/${title}`,
    favoritedAt: new Date(iso),
  });
  const sorted = sortFavorites([item("old", "2026-01-01"), item("new", "2026-06-01"), item("mid", "2026-03-01")]);
  assert.deepEqual(sorted.map((f) => f.title), ["new", "mid", "old"]);
});

test("a model favorited inside a project keeps both ids", () => {
  const projectId = "9c5da7ed-a4df-4718-9d0c-2538e2952489";
  const templateId = "1f0e0a52-3c1e-4d7b-9a51-7d3a6c1e2b40";
  assert.equal(isFavoriteKind("project-template"), true);
  const targetId = projectTemplateTargetId(projectId, templateId);
  assert.equal(isValidTargetId(targetId), true);
  assert.deepEqual(parseProjectTemplateTargetId(targetId), { projectId, templateId });
  assert.equal(parseProjectTemplateTargetId(templateId), null);
  assert.equal(parseProjectTemplateTargetId("a:b"), null);
});
