import assert from "node:assert/strict";
import test from "node:test";

import { canAccessProject } from "./project-access";

test("canAccessProject requires manager and ownership", () => {
  assert.equal(canAccessProject({ userId: "u1", isManager: true, projectOwnerUserId: "u1" }), true);
  assert.equal(canAccessProject({ userId: "u1", isManager: true, projectOwnerUserId: "u2" }), false);
  assert.equal(canAccessProject({ userId: "u1", isManager: false, projectOwnerUserId: "u1" }), false);
  assert.equal(canAccessProject({ userId: null, isManager: true, projectOwnerUserId: "u1" }), false);
  assert.equal(canAccessProject({ userId: "u1", isManager: true, projectOwnerUserId: null }), false);
});
