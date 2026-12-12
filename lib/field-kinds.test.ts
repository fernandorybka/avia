import assert from "node:assert/strict";
import test from "node:test";

import { resolveCanonicalWildcardKey } from "./wildcard-catalog";
import {
  applyMask,
  completeOnBlur,
  fieldKind,
  fieldWarning,
  formatLoaded,
  inputProps,
  isProjectField,
  projectFieldValues,
  savedByDefault,
  extensoOf,
  hasRubricaFields,
  isRubricaCodeField,
  rubricaFieldValues,
  derivedFields,
  missingFields,
  nextMissing,
  valorPorExtenso,
  todayValue,
  withFieldDefaults,
} from "./field-kinds";

const BACKSPACE = { inputType: "deleteContentBackward" };
const DELETE = { inputType: "deleteContentForward" };
const PASTE = { inputType: "insertFromPaste" };
const typed = (data: string) => ({ inputType: "insertText", data });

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
  assert.equal(fieldKind("EMPRESA_ENDERECO_CEP"), "cep");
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
  assert.deepEqual(applyMask("cpf", "123.456.78901", 11, BACKSPACE), { value: "123.456.780-1", caret: 10 });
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

test("fieldKind resolves catalog aliases", () => {
  assert.equal(fieldKind("MÊS ATUAL"), "mes");
  assert.equal(fieldKind("DIA_ATUAL"), "dia");
  assert.equal(fieldKind("CELULAR"), "telefone");
});

test("applyMask: deleting a thousands dot removes the digit before it", () => {
  // "1.500", Backspace with the caret after "." → browser gives "1500", caret 1
  assert.deepEqual(applyMask("valor", "1500", 1, BACKSPACE), { value: "500", caret: 0 });
  // Delete with the caret before "-" in a CEP → browser gives "50000000", caret 5
  assert.deepEqual(applyMask("cep", "50000000", 5, DELETE), { value: "50000-00", caret: 5 });
});

test("applyMask keeps a value being edited as thousands", () => {
  // "1.500" with the last 0 deleted is "1.50": still thousands, not 1,50
  assert.equal(applyMask("valor", "1.50", 4, BACKSPACE).value, "150");
});

test("completeOnBlur keeps a valor that isn't an amount", () => {
  assert.equal(completeOnBlur("valor", "a combinar"), "a combinar");
  assert.equal(completeOnBlur("valor", "R$ 1.500,00 (mil e quinhentos reais)"), "R$ 1.500,00 (mil e quinhentos reais)");
  assert.equal(completeOnBlur("valor", "R$ 1.500"), "1.500,00");
});

test("applyMask leaves free text alone", () => {
  assert.deepEqual(applyMask("cpf", "não possuix", 11, typed("x")), { value: "não possuix", caret: 11 });
  assert.equal(applyMask("cpf", "não possu", 9, BACKSPACE).value, "não possu");
  assert.equal(applyMask("cnpj", "não possui", 10, typed("i")).value, "não possui");
  assert.equal(applyMask("cnpj", "isento", 6, typed("o")).value, "isento");
  assert.equal(applyMask("valor", "a combinar", 10, typed("r")).value, "a combinar");
  assert.equal(applyMask("cpf", "123", 3, typed("3")).value, "123");
  assert.equal(applyMask("cpf", "1234", 4, typed("4")).value, "123.4");
});

test("applyMask: telefone drops the country code", () => {
  assert.equal(applyMask("telefone", "+55 11 99999-8888", 17, PASTE).value, "(11) 99999-8888");
  assert.equal(applyMask("telefone", "5511999998888", 13, PASTE).value, "(11) 99999-8888");
  assert.equal(applyMask("telefone", "55999998888", 11, typed("8")).value, "(55) 99999-8888");
});

test("applyMask: a typed dot in valor is the decimal comma", () => {
  assert.deepEqual(applyMask("valor", "1.500.", 6, typed(".")), { value: "1.500,", caret: 6 });
  assert.equal(applyMask("valor", "1.500,5.", 8, typed(".")).value, "1.500,5");
});

test("applyMask: pasted amounts in any common format", () => {
  assert.equal(applyMask("valor", "1,500.50", 8, PASTE).value, "1.500,50");
  assert.equal(applyMask("valor", "0.50", 4, PASTE).value, "0,50");
  assert.equal(applyMask("valor", "150.50", 6, PASTE).value, "150,50");
  assert.equal(applyMask("valor", "R$ 1.500,00", 11, PASTE).value, "1.500,00");
  assert.equal(applyMask("valor", "1500.5", 6, PASTE).value, "1.500,50");
});

test("applyMask: valor keeps the caret counted from the right", () => {
  assert.deepEqual(applyMask("valor", ",", 1, typed(",")), { value: "0,", caret: 2 });
  assert.deepEqual(applyMask("valor", "0,5", 3, typed("5")), { value: "0,5", caret: 3 });
});

test("inputProps per kind", () => {
  assert.deepEqual(inputProps("cpf"), { inputMode: "numeric" });
  assert.deepEqual(inputProps("cnpj"), { autoCapitalize: "characters" });
  assert.deepEqual(inputProps("email"), { inputMode: "email" });
  assert.deepEqual(inputProps("texto"), {});
});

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

test("valorPorExtenso", () => {
  const cases: [number, string][] = [
    [0, "zero reais"],
    [1, "um centavo"],
    [50, "cinquenta centavos"],
    [100, "um real"],
    [200, "dois reais"],
    [1_000, "dez reais"],
    [1_700, "dezessete reais"],
    [2_150, "vinte e um reais e cinquenta centavos"],
    [10_000, "cem reais"],
    [10_100, "cento e um reais"],
    [99_999, "novecentos e noventa e nove reais e noventa e nove centavos"],
    [100_000, "mil reais"],
    [100_100, "mil e um reais"],
    [125_000, "mil duzentos e cinquenta reais"],
    [130_000, "mil e trezentos reais"],
    [150_050, "mil e quinhentos reais e cinquenta centavos"],
    [200_000_00, "duzentos mil reais"],
    [1_234_567_89, "um milhão duzentos e trinta e quatro mil quinhentos e sessenta e sete reais e oitenta e nove centavos"],
    [1_000_000_00, "um milhão de reais"],
    [2_500_000_00, "dois milhões e quinhentos mil reais"],
    [3_000_000_000_00, "três bilhões de reais"],
  ];
  for (const [cents, text] of cases) assert.equal(valorPorExtenso(cents), text, String(cents));
});

test("derivedFields: X_EXTENSO follows the valor field X", () => {
  const keys = ["VALOR_PAGAMENTO", "VALOR_PAGAMENTO_EXTENSO", "VALOR_TOTAL", "NOME_EXTENSO", "VALOR_UNITARIO_EXTENSO"];
  assert.deepEqual(derivedFields(keys), [{ key: "VALOR_PAGAMENTO_EXTENSO", from: "VALOR_PAGAMENTO" }]);
  assert.deepEqual(derivedFields(["VALOR", "VALOR_EXTENSO"]), [{ key: "VALOR_EXTENSO", from: "VALOR" }]);
});

test("withFieldDefaults writes the extenso from its valor", () => {
  assert.deepEqual(
    withFieldDefaults(["VALOR", "VALOR_EXTENSO"], { VALOR: "1500", VALOR_EXTENSO: "antigo" }, today),
    { VALOR: "1.500,00", VALOR_EXTENSO: "mil e quinhentos reais" },
  );
  // Nothing to write it from: the saved text stays
  assert.deepEqual(
    withFieldDefaults(["VALOR", "VALOR_EXTENSO"], { VALOR: "a combinar", VALOR_EXTENSO: "a combinar" }, today),
    { VALOR: "a combinar", VALOR_EXTENSO: "a combinar" },
  );
});

const fill = {
  name: "Quando um lugar teima",
  lawOrCall: "SIC 2026",
  year: 2026,
  identifier: "123/2026",
  approvedCents: 15_000_000,
  proponent: { name: "Amandinha Produções", values: { NOME: "Amandinha Produções", CNPJ: "11222333000181", CEI: "999" } },
  rubricas: [],
};

test("projectFieldValues fills project and proponent fields", () => {
  const keys = [
    "NOME", "PROJETO", "PROJETO_NOME", "EDITAL", "PROJETO_ANO", "PRONAC", "PROJETO_VALOR",
    "PROJETO_VALOR_EXTENSO", "PROPONENTE", "PROPONENTE_NOME", "PROPONENTE_CNPJ", "CEI_PROPONENTE", "PROPONENTE_RG",
  ];
  assert.deepEqual(projectFieldValues(keys, fill), {
    PROJETO: "Quando um lugar teima",
    PROJETO_NOME: "Quando um lugar teima",
    EDITAL: "SIC 2026",
    PROJETO_ANO: "2026",
    PRONAC: "123/2026",
    PROJETO_VALOR: "150.000,00",
    PROPONENTE: "Amandinha Produções",
    PROPONENTE_NOME: "Amandinha Produções",
    PROPONENTE_CNPJ: "11222333000181",
    CEI_PROPONENTE: "999",
    PROPONENTE_RG: "",
  });
  // Missing data clears the field: a value from another project never lingers
  assert.deepEqual(
    projectFieldValues(["PROJETO_EDITAL", "PROPONENTE_NOME"], { ...fill, lawOrCall: null, proponent: null }),
    { PROJETO_EDITAL: "", PROPONENTE_NOME: "" },
  );
});

test("isProjectField and kinds of proponent fields", () => {
  assert.equal(isProjectField("PROJETO_NOME"), true);
  assert.equal(isProjectField("PROJETO_VALOR_EXTENSO"), true);
  assert.equal(isProjectField("CEI_PROPONENTE"), true);
  assert.equal(isProjectField("PRONAC"), true);
  assert.equal(isProjectField("NOME"), false);
  assert.equal(fieldKind("PROPONENTE_CPF"), "cpf");
  assert.equal(fieldKind("CNPJ_PROPONENTE"), "cnpj");
  assert.equal(fieldKind("PROJETO_VALOR"), "valor");
  assert.equal(fieldKind("PROPONENTE_NOME"), "texto");
});

test("savedByDefault: what changes every document starts unsaved", () => {
  for (const key of ["NOME", "CPF", "CEP", "EMAIL", "VALORES"]) assert.equal(savedByDefault(key), true, key);
  for (const key of ["DIA", "MES_ATUAL", "DATA", "VALOR", "VALOR_TOTAL", "VALOR_PAGAMENTO_EXTENSO", "PROJETO_NOME", "CEI_PROPONENTE"]) {
    assert.equal(savedByDefault(key), false, key);
  }
});

test("project names stay out of the global catalog", () => {
  // Renaming them globally would rewrite keys of models and saved values already in use
  for (const key of ["EDITAL", "LEI", "PRONAC", "PROCESSO", "VALOR_APROVADO"]) {
    assert.equal(resolveCanonicalWildcardKey(key), key);
  }
  assert.deepEqual(projectFieldValues(["EDITAL", "LEI", "PRONAC", "PROCESSO", "VALOR_APROVADO"], fill), {
    EDITAL: "SIC 2026",
    LEI: "SIC 2026",
    PRONAC: "123/2026",
    PROCESSO: "123/2026",
    VALOR_APROVADO: "150.000,00",
  });
  assert.equal(isProjectField("EDITAL"), true);
});

test("valorPorExtenso: trillions, and amounts too large are not written", () => {
  assert.equal(valorPorExtenso(100_000_000_000_000), "um trilhão de reais");
  assert.equal(extensoOf("9.999.999.999.999.999.999,00"), null);
});

test("proponent date fields are not today's date", () => {
  assert.equal(fieldKind("PROPONENTE_DATA"), "texto");
  assert.equal(fieldKind("ANO_PROPONENTE"), "texto");
  assert.equal(savedByDefault("PROPONENTE_DATA"), false);
});

test("derivedFields matches catalog aliases of the source", () => {
  assert.deepEqual(derivedFields(["PROJETO_VALOR", "PROJETO_VALOR_EXTENSO"]), [{ key: "PROJETO_VALOR_EXTENSO", from: "PROJETO_VALOR" }]);
});

test("projectFieldValues leaves derived fields to their source", () => {
  const values = projectFieldValues(["PROPONENTE_VALOR", "PROPONENTE_VALOR_EXTENSO"], {
    ...fill,
    proponent: { name: "X", values: { VALOR: "1500" } },
  });
  assert.deepEqual(values, { PROPONENTE_VALOR: "1500" });
});

test("rubrica fields: code and name of the picked rubrica", () => {
  const rubrica = { id: "r1", code: "1.2", name: "Produtor / Coordenador de cena" };
  const keys = ["NOME", "RUBRICA", "NOME_RUBRICA", "UNIDADE"];
  assert.equal(hasRubricaFields(keys), true);
  assert.equal(hasRubricaFields(["NOME", "UNIDADE"]), false);
  assert.deepEqual(rubricaFieldValues(keys, rubrica), { RUBRICA: "1.2", NOME_RUBRICA: "Produtor / Coordenador de cena" });
  // No code: the code field keeps what it has, only the name is written
  assert.deepEqual(rubricaFieldValues(keys, { ...rubrica, code: null }), { NOME_RUBRICA: "Produtor / Coordenador de cena" });
  // None picked: the fields are left to the person's saved values
  assert.deepEqual(rubricaFieldValues(keys, null), {});
  // Picked per document, so not kept with the person
  for (const key of ["RUBRICA", "RUBRICA_CODIGO", "RUBRICA_NUMERO", "NOME_RUBRICA", "RUBRICA_NOME"])
    assert.equal(savedByDefault(key), false, key);
});

test("rubrica code fields open the rubrica search", () => {
  for (const key of ["RUBRICA", "RUBRICA_CODIGO", "RUBRICA_NUMERO"]) assert.equal(isRubricaCodeField(key), true, key);
  for (const key of ["NOME_RUBRICA", "RUBRICA_NOME", "NOME"]) assert.equal(isRubricaCodeField(key), false, key);
  assert.deepEqual(rubricaFieldValues(["RUBRICA_NUMERO", "NOME_RUBRICA"], { id: "r", code: "7", name: "Luz" }), {
    RUBRICA_NUMERO: "7",
    NOME_RUBRICA: "Luz",
  });
});
