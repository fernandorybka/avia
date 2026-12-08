import assert from "node:assert/strict";
import test from "node:test";

import { PERMISSIONS, isRole, normalizeEmail, parseEmailList, permissionsForRoles } from "./permissions";

test("admin gets every permission", () => {
  assert.deepEqual([...permissionsForRoles(["admin"])].sort(), [...PERMISSIONS].sort());
});

test("roles add up and unknown roles are ignored", () => {
  assert.deepEqual([...permissionsForRoles(["merch_seller", "project_manager", "ghost"])].sort(), [
    "merch:sell",
    "projects:use",
  ]);
  assert.equal(permissionsForRoles([]).size, 0);
});

test("merch_seller cannot manage inventory, merch_manager can", () => {
  assert.equal(permissionsForRoles(["merch_seller"]).has("merch:manage_inventory"), false);
  assert.equal(permissionsForRoles(["merch_manager"]).has("merch:manage_inventory"), true);
});

test("isRole rejects prototype keys and unknown names", () => {
  assert.equal(isRole("admin"), true);
  assert.equal(isRole("toString"), false);
  assert.equal(isRole("superuser"), false);
  assert.equal(isRole(42), false);
});

test("parseEmailList trims, lowercases and drops empties", () => {
  assert.deepEqual([...parseEmailList(" Ana@x.com, ,bia@y.com ")], ["ana@x.com", "bia@y.com"]);
  assert.equal(parseEmailList(undefined).size, 0);
});

test("normalizeEmail lowercases valid addresses and rejects junk", () => {
  assert.equal(normalizeEmail("  Ana@X.com "), "ana@x.com");
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(normalizeEmail(undefined), null);
});

test("bordero is admin-only for now", () => {
  assert.equal(permissionsForRoles(["admin"]).has("bordero:manage"), true);
  for (const role of ["merch_seller", "merch_manager", "project_manager"]) {
    assert.equal(permissionsForRoles([role]).has("bordero:manage"), false);
  }
});

test("palette switcher is admin-only for now", () => {
  assert.equal(permissionsForRoles(["admin"]).has("appearance:palettes"), true);
  for (const role of ["merch_seller", "merch_manager", "project_manager"]) {
    assert.equal(permissionsForRoles([role]).has("appearance:palettes"), false);
  }
});
