import assert from "node:assert/strict";
import test from "node:test";

import {
  applyMask,
  completeOnBlur,
  fieldKind,
  fieldWarning,
  formatLoaded,
  todayValue,
  withFieldDefaults,
} from "./field-kinds";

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

test("fieldKind resolves catalog aliases", () => {
  assert.equal(fieldKind("MÊS ATUAL"), "mes");
  assert.equal(fieldKind("DIA_ATUAL"), "dia");
  assert.equal(fieldKind("CELULAR"), "telefone");
});

test("applyMask: deleting a thousands dot removes the digit before it", () => {
  // "1.500", Backspace with the caret after "." → browser gives "1500", caret 1
  assert.deepEqual(applyMask("valor", "1500", 1, "backward"), { value: "500", caret: 0 });
  // Delete with the caret before "-" in a CEP → browser gives "50000000", caret 5
  assert.deepEqual(applyMask("cep", "50000000", 5, "forward"), { value: "50000-00", caret: 5 });
});

test("applyMask keeps a value being edited as thousands", () => {
  // "1.500" with the last 0 deleted is "1.50": still thousands, not 1,50
  assert.equal(applyMask("valor", "1.50", 4, "backward").value, "150");
});
