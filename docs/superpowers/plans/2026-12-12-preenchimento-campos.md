# Datas automáticas e máscaras no formulário de gerar documento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Date fields come filled with today, and CPF/CNPJ/CEP/telefone/valor fields are formatted as typed, with non-blocking warnings for invalid CPF, CNPJ and e-mail.

**Architecture:** A pure module `lib/field-kinds.ts` maps a canonical `fieldKey` to a kind and, per kind, gives the today value, the typing mask (with caret), the blur completion, the load formatting and the warning. `components/TemplateForm.tsx` only calls it. The catalog gains `DATA`.

**Tech Stack:** Next.js 16 / React 19, react-hook-form 7, TypeScript, `node:test` via `tsx --test lib/*.test.ts`.

**Spec:** `docs/superpowers/specs/2026-12-12-preenchimento-campos-design.md`

## Global Constraints

- Month by extenso, lowercase: `dezembro`. `MES` and `MES_ATUAL` behave the same.
- `DIA` two digits (`05`); `ANO` four digits; `DATA` = `12 de dezembro de 2026` (day without leading zero in `DATA`).
- Masks: CPF `000.000.000-00`; CNPJ `00.000.000/0000-00`; CEP/ENDERECO_CEP `00000-000`; TELEFONE `(00) 0000-0000` or `(00) 00000-0000`; VALOR `1.234,56`.
- Valor kind = `VALOR` or any key starting with `VALOR_`, except keys ending in `_EXTENSO`.
- Warnings never block generating. Warning copy (exact): CPF `CPF inválido — confira os números.`; CNPJ `CNPJ inválido — confira os números.`; EMAIL `E-mail parece incompleto.`
- Date fields: filled with today on blank form, after loading a person, and after generating; still editable; "Salvar" switch starts off.
- Fields of unknown kind behave exactly as today.
- CNPJ accepts the alphanumeric format (in force since July 2026): first 12 positions `[0-9A-Z]`, last 2 digits; check digits computed with `charCode - 48`. Letters typed lowercase are uppercased.
- All user-facing text in Portuguese.

## Review Focus

1. A saved value that doesn't fit the mask (CPF `"não possui"`, a 9-digit CPF) is shown untouched on load, not stripped — test in Task 1 (`formatLoaded`).
2. Editing in the middle of a masked value keeps the caret next to the edited character, not jumping to the end — test in Task 1 (`applyMask` caret cases).
3. After "Salvar e Gerar", the form resets from the DB; date fields (not saved) must refill with today, not go blank and fail validation on the next generate — test in Task 1 (`withFieldDefaults`) and manual check in Task 3.
4. Pasting a valor in US/raw form (`1500.5`, `R$ 1.500,00`) ends as `1.500,50` / `1.500,00` — tests in Task 1.
5. Deleting a mask separator with Backspace (caret right after `-` in a CPF) must not leave the user stuck — the digit before it is removed — test in Task 1.

---

### Task 1: `lib/field-kinds.ts`

**Files:**
- Create: `lib/field-kinds.ts`
- Test: `lib/field-kinds.test.ts`

**Interfaces:**
- Produces:
  - `type FieldKind = "dia" | "mes" | "ano" | "data" | "cpf" | "cnpj" | "cep" | "telefone" | "email" | "valor" | "texto"`
  - `fieldKind(fieldKey: string): FieldKind` — input is already canonical (`MES_ATUAL`, `ENDERECO_CEP`).
  - `isDateKind(kind: FieldKind): boolean`
  - `todayValue(kind: FieldKind, today: Date): string | null` — null for non-date kinds.
  - `applyMask(kind: FieldKind, value: string, caret: number, deleting?: "backward" | "forward"): { value: string; caret: number }` — identity for kinds without a mask (`dia`…`data`, `email`, `texto`).
  - `completeOnBlur(kind: FieldKind, value: string): string` — only `valor` changes.
  - `formatLoaded(kind: FieldKind, value: string): string` — formats only when the value fits the kind completely (CPF 11 digits, CNPJ 14 chars, CEP 8, telefone 10–11, valor parseable via `parseAmountToCents` from `lib/money.ts`); otherwise returns it unchanged.
  - `fieldWarning(kind: FieldKind, value: string): string | null` — null for empty values and while incomplete (CPF < 11 digits, CNPJ < 14 chars): warn only on a complete wrong value, or on a non-empty e-mail not matching `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`.
  - `withFieldDefaults(fieldKeys: string[], values: Record<string, string>, today: Date): Record<string, string>` — every key present (missing → `""`), date kinds set to `todayValue`, other values passed through `formatLoaded`.

- [ ] **Step 1: Write the failing tests** in `lib/field-kinds.test.ts` (style of `lib/money.test.ts`):

```ts
const today = new Date(2026, 11, 5); // 5 de dezembro de 2026

test("fieldKind maps canonical keys", () => {
  assert.equal(fieldKind("DIA"), "dia");
  assert.equal(fieldKind("MES"), "mes");
  assert.equal(fieldKind("MES_ATUAL"), "mes");
  assert.equal(fieldKind("ANO"), "ano");
  assert.equal(fieldKind("DATA"), "data");
  assert.equal(fieldKind("CPF"), "cpf");
  assert.equal(fieldKind("CNPJ"), "cnpj");
  assert.equal(fieldKind("CEP"), "cep");
  assert.equal(fieldKind("ENDERECO_CEP"), "cep");
  assert.equal(fieldKind("TELEFONE"), "telefone");
  assert.equal(fieldKind("EMAIL"), "email");
  assert.equal(fieldKind("VALOR"), "valor");
  assert.equal(fieldKind("VALOR_TOTAL"), "valor");
  assert.equal(fieldKind("VALOR_EXTENSO"), "texto");
  assert.equal(fieldKind("VALOR_TOTAL_EXTENSO"), "texto");
  assert.equal(fieldKind("VALORES"), "texto");
  assert.equal(fieldKind("NOME"), "texto");
});

test("todayValue", () => {
  assert.equal(todayValue("dia", today), "05");
  assert.equal(todayValue("mes", today), "dezembro");
  assert.equal(todayValue("ano", today), "2026");
  assert.equal(todayValue("data", today), "5 de dezembro de 2026");
  assert.equal(todayValue("data", new Date(2026, 2, 1)), "1 de março de 2026");
  assert.equal(todayValue("cpf", today), null);
});

test("applyMask formats while typing", () => {
  assert.deepEqual(applyMask("cpf", "1234", 4), { value: "123.4", caret: 5 });
  assert.deepEqual(applyMask("cpf", "12345678901", 11), { value: "123.456.789-01", caret: 14 });
  assert.equal(applyMask("cpf", "123456789012345", 15).value, "123.456.789-01"); // capped
  assert.equal(applyMask("cnpj", "11222333000181", 14).value, "11.222.333/0001-81");
  assert.equal(applyMask("cnpj", "12abc34501de35", 14).value, "12.ABC.345/01DE-35");
  assert.equal(applyMask("cep", "50000000", 8).value, "50000-000");
  assert.equal(applyMask("telefone", "8133334444", 10).value, "(81) 3333-4444");
  assert.equal(applyMask("telefone", "81987654321", 11).value, "(81) 98765-4321");
  assert.equal(applyMask("valor", "1234567", 7).value, "1.234.567");
  assert.equal(applyMask("valor", "1234,5", 6).value, "1.234,5");
  assert.equal(applyMask("valor", "1234,567", 8).value, "1.234,56");
  assert.equal(applyMask("valor", "R$ 1.500,00", 11).value, "1.500,00");
  assert.equal(applyMask("valor", "1500.5", 6).value, "1.500,5");
  assert.deepEqual(applyMask("texto", "abc", 2), { value: "abc", caret: 2 });
});

test("applyMask keeps the caret by the edited character", () => {
  // typed "9" after "123." in "123.456.789-01" → digits 1239456789 01 (capped)
  assert.deepEqual(applyMask("cpf", "123.9456.789-01", 5), { value: "123.945.678-90", caret: 5 });
  // Backspace right after "-": browser gives "123.456.78901", caret 11
  assert.deepEqual(applyMask("cpf", "123.456.78901", 11, "backward"), { value: "123.456.780-1", caret: 10 });
});

test("completeOnBlur", () => {
  assert.equal(completeOnBlur("valor", "1.500"), "1.500,00");
  assert.equal(completeOnBlur("valor", "1.500,5"), "1.500,50");
  assert.equal(completeOnBlur("valor", "1.500,"), "1.500,00");
  assert.equal(completeOnBlur("valor", ""), "");
  assert.equal(completeOnBlur("cpf", "123"), "123");
});

test("formatLoaded only formats complete values", () => {
  assert.equal(formatLoaded("cpf", "12345678901"), "123.456.789-01");
  assert.equal(formatLoaded("cpf", "123.456.789-01"), "123.456.789-01");
  assert.equal(formatLoaded("cpf", "não possui"), "não possui");
  assert.equal(formatLoaded("cpf", "123456789"), "123456789");
  assert.equal(formatLoaded("valor", "1500"), "1.500,00");
  assert.equal(formatLoaded("valor", "a combinar"), "a combinar");
  assert.equal(formatLoaded("texto", "Rua X"), "Rua X");
});

test("fieldWarning", () => {
  assert.equal(fieldWarning("cpf", "529.982.247-25"), null);
  assert.equal(fieldWarning("cpf", "529.982.247-26"), "CPF inválido — confira os números.");
  assert.equal(fieldWarning("cpf", "111.111.111-11"), "CPF inválido — confira os números.");
  assert.equal(fieldWarning("cpf", "529.982"), null);
  assert.equal(fieldWarning("cnpj", "11.222.333/0001-81"), null);
  assert.equal(fieldWarning("cnpj", "11.222.333/0001-82"), "CNPJ inválido — confira os números.");
  assert.equal(fieldWarning("cnpj", "12.ABC.345/01DE-35"), null);
  assert.equal(fieldWarning("email", "ana@exemplo.com"), null);
  assert.equal(fieldWarning("email", "ana@exemplo"), "E-mail parece incompleto.");
  assert.equal(fieldWarning("email", ""), null);
});

test("withFieldDefaults fills dates and formats loaded values", () => {
  assert.deepEqual(
    withFieldDefaults(["NOME", "CPF", "DIA", "MES_ATUAL", "EMAIL"], { NOME: "Ana", CPF: "12345678901", DIA: "01" }, today),
    { NOME: "Ana", CPF: "123.456.789-01", DIA: "05", MES_ATUAL: "dezembro", EMAIL: "" },
  );
});
```

- [ ] **Step 2: Run and see it fail**

Run: `npx tsx --test lib/field-kinds.test.ts`
Expected: FAIL — cannot find module `./field-kinds`.

- [ ] **Step 3: Implement `lib/field-kinds.ts`** with the interfaces above. Approach:
  - Mask = pattern of slots over the "significant" characters (digits; for CNPJ `[0-9A-Z]` after uppercasing). `applyMask` counts significant characters before the caret, rebuilds the formatted string, and puts the caret after that many significant characters. With `deleting === "backward"`, if the raw value has the same significant characters as the previous formatted value would (i.e. only a separator was removed), the significant character before the caret is removed too — the test above pins the outcome; the form passes `"backward"` when `inputType === "deleteContentBackward"`.
  - Valor: drop everything but digits, `,` and `.`; if there's no `,` and the value ends in `.` + 1–2 digits, that dot is the decimal mark; otherwise dots are thousand marks and are dropped; keep the first `,`, at most 2 decimals; group the integer part with `.`. Strip leading zeros of the integer part except a single `0`.
  - Month names: fixed Portuguese array (no `Intl`, so server/browser/test locales can't differ).
  - CPF/CNPJ check digits: standard mod-11 weights; CNPJ value of a char = `charCodeAt(0) - 48`; all-same-digit CPF/CNPJ is invalid.

- [ ] **Step 4: Run and see it pass**

Run: `npx tsx --test lib/field-kinds.test.ts` then `npm test`
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/field-kinds.ts lib/field-kinds.test.ts
git commit -m "feat(documentos): field kinds with date defaults, masks and warnings"
```

### Task 2: `DATA` in the wildcard catalog

**Files:**
- Modify: `lib/wildcard-catalog.ts` (CATALOG, after `ANO`)
- Test: `lib/wildcard-catalog.test.ts` (new)

- [ ] **Step 1: Write the failing test** in `lib/wildcard-catalog.test.ts`:

```ts
test("DATA is a canonical key", () => {
  assert.ok(getCanonicalWildcardKeys().includes("DATA"));
  assert.equal(resolveCanonicalWildcardKey("data"), "DATA");
});
```

- [ ] **Step 2: Run** `npx tsx --test lib/wildcard-catalog.test.ts` — Expected: FAIL on the first assertion.
- [ ] **Step 3: Add** `{ key: "DATA", aliases: ["DATA_ATUAL"] }` to CATALOG.
- [ ] **Step 4: Run** `npm test` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat(modelos): DATA in the wildcard catalog`.

### Task 3: Wire field kinds into `TemplateForm`

**Files:**
- Modify: `components/TemplateForm.tsx`

**Interfaces:**
- Consumes: everything Task 1 produces.

- [ ] **Step 1: Defaults.** Replace the three places that build form values (`defaultValues`, the `reset` in `loadValues` for both "new" and a loaded person, and `syncedData` after generating) with `withFieldDefaults(placeholders.map(p => p.fieldKey), values, new Date())`.
- [ ] **Step 2: Save switch.** `shouldSaveMap` initial state: `false` for keys where `isDateKind(fieldKind(key))`, `true` otherwise.
- [ ] **Step 3: Masks.** For each field with a non-identity kind, wrap `register(key)`'s `onChange`: read `e.target.value`, `selectionStart` and `(e.nativeEvent as InputEvent).inputType`; call `applyMask`; write the value back to `e.target.value` and `setSelectionRange(caret, caret)` before passing the event to react-hook-form's `onChange`. Wrap `onBlur` the same way with `completeOnBlur` (use `setValue(key, …)` when it changes). Input attributes: `inputMode="numeric"` for cpf/cep/telefone, `"decimal"` for valor, `type="email"` for email; cnpj keeps the default (letters allowed).
- [ ] **Step 4: Warnings.** `useWatch({ control })` for all values; under each field, when `fieldWarning(...)` is non-null and there's no required-field error, render `<p className="text-xs font-medium text-amber-600 dark:text-amber-400">{warning}</p>`. Submit is not affected.
- [ ] **Step 5: Check types and lint**

Run: `npx tsc --noEmit && npm run lint`
Expected: no errors.

- [ ] **Step 6: Manual check in the browser** (`npm run dev`, open a model with NOME, CPF, CNPJ, CEP, TELEFONE, EMAIL, VALOR, DIA, MES, ANO, DATA — create one if needed):
  - Blank form: DIA/MES/ANO/DATA show today; their "Salvar" switches are off.
  - Type `12345678901` in CPF → `123.456.789-01`; fix a digit in the middle → caret stays put; `529.982.247-26` shows the CPF warning; generate still works.
  - VALOR: type `1500` → `1.500`; leave the field → `1.500,00`.
  - Generate, then: date fields still show today (not blank); generating again succeeds.
  - Load a person whose CPF was saved without punctuation → shows formatted.

- [ ] **Step 7: Commit** `feat(documentos): date defaults, masks and warnings in the generate form`.
