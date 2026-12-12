# Campos que faltam — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Highlight the empty fields of a loaded person, jump to them, and make Enter go to the next empty field.
**Architecture:** Pure helpers in `lib/field-kinds/missing.ts`, exported from `lib/field-kinds/index.ts`; `components/TemplateForm.tsx` renders.
**Spec:** `docs/superpowers/specs/2026-12-12-campos-faltando-design.md`

## Global Constraints
- Copy (exact): "Faltam {n} campos para {nome}", "Falta 1 campo para {nome}", "Ir para o próximo", "Tudo preenchido", "falta preencher".
- A value is empty when it is blank after `trim()`.

## Review Focus
1. Generating re-runs the load effect (selectedProfile becomes the new id): must not steal focus then — only a pick from the select focuses.
2. Enter while the current field is the only empty one submits (validation then flags it), never loops.
3. Banner and highlights only once the picked person's values have loaded (`loadedProfile === selectedProfile`), so the previous person's values don't flash as "faltando".

### Task 1: `missing.ts`
**Files:** Create `lib/field-kinds/missing.ts`; modify `lib/field-kinds/index.ts` (re-export); test in `lib/field-kinds.test.ts`.
**Produces:** `missingFields(fieldKeys: string[], values: Record<string, string | undefined>): string[]` (in fieldKeys order); `nextMissing(fieldKeys: string[], values: Record<string, string | undefined>, after?: string): string | null` (first missing after `after`, wrapping around, never `after` itself; with no `after`, the first missing).
- [ ] Failing tests:
```ts
test("missingFields and nextMissing", () => {
  const keys = ["NOME", "CPF", "RG", "CEP"];
  const values = { NOME: "Ana", CPF: " ", RG: undefined, CEP: "50000-000" };
  assert.deepEqual(missingFields(keys, values), ["CPF", "RG"]);
  assert.equal(nextMissing(keys, values), "CPF");
  assert.equal(nextMissing(keys, values, "CPF"), "RG");
  assert.equal(nextMissing(keys, values, "RG"), "CPF");
  assert.equal(nextMissing(keys, values, "CEP"), "CPF");
  assert.equal(nextMissing(keys, { NOME: "Ana", CPF: "1", RG: "", CEP: "1" }, "RG"), null);
  assert.equal(nextMissing(keys, { NOME: "a", CPF: "b", RG: "c", CEP: "d" }), null);
});
```
- [ ] Run `npx tsx --test lib/field-kinds.test.ts` → FAIL; implement; → PASS; `npm test` → PASS; commit.

### Task 2: Form
**Files:** Modify `components/TemplateForm.tsx`.
- [ ] `showMissing = selectedProfile !== "new" && loadedProfile === selectedProfile`; `missing = missingFields(fieldKeys, watchedValues)`.
- [ ] Banner above the fields grid when `showMissing` (amber when something is missing, muted "Tudo preenchido" otherwise), button `type="button"` focuses `nextMissing(fieldKeys, getValues(), focused key or undefined)` via `setFocus`.
- [ ] Field: when `showMissing`, empty, and no error → amber border class and `<p>` "falta preencher".
- [ ] A ref `focusFirstMissing` set true in the Select's `onValueChange` (person picked); after the person's `reset`, if set, clear it and `setFocus(nextMissing(fieldKeys, values))` when non-null.
- [ ] Input `onKeyDown`: Enter (not `isComposing`) → `next = nextMissing(fieldKeys, getValues(), key)`; if `next`, `preventDefault()` and `setFocus(next)`.
- [ ] `npx tsc --noEmit` (ignore stale `.next/`), `npm run lint`; browser: pick a person with gaps → focus on first gap, banner count, highlight disappears as typed, Enter jumps, button jumps; commit.
