import assert from "node:assert/strict";
import test from "node:test";

import { staleFieldUpdates } from "./person-values";

test("staleFieldUpdates: fresh values for fields not edited since shown", () => {
  const keys = ["NOME", "CPF", "RG", "DIA"];
  const shown = { NOME: "Ana", CPF: "1", RG: "", DIA: "05" };
  const fresh = { NOME: "Ana Maria", CPF: "2", RG: "9", DIA: "05" };
  assert.deepEqual(staleFieldUpdates(keys, shown, fresh, new Set(["CPF"])), { NOME: "Ana Maria", RG: "9" });
  assert.deepEqual(staleFieldUpdates(keys, shown, shown, new Set()), {});
  // A field the fresh values no longer have goes blank
  assert.deepEqual(staleFieldUpdates(["RG"], { RG: "9" }, { RG: "" }, new Set()), { RG: "" });
});
