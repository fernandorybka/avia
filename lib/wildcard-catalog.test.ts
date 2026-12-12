import assert from "node:assert/strict";
import test from "node:test";

import { getCanonicalWildcardKeys, resolveCanonicalWildcardKey } from "./wildcard-catalog";

test("DATA is a canonical key", () => {
  assert.ok(getCanonicalWildcardKeys().includes("DATA"));
  assert.equal(resolveCanonicalWildcardKey("data"), "DATA");
  assert.equal(resolveCanonicalWildcardKey("DATA ATUAL"), "DATA");
});
