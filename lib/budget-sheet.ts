import readXlsxFile from "read-excel-file/node";
import { columnLetter, type SheetCell, type SheetData } from "./budget-mapping";
import { inspectZipContainer, ZipLimitError, type ZipLimitReason } from "./zip-limits";

/**
 * Server-side reading of budget spreadsheets. Everything here runs before any value
 * is trusted: container checks first (size, zip bomb, macros; see zip-limits.ts), then cell limits.
 * Formulas are never evaluated — read-excel-file returns the value Excel cached.
 */

export const MAX_BUDGET_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 200;
export const MAX_ROWS = 5000;
export const MAX_COLUMNS = 50;
export const MAX_CELL_LENGTH = 500;

/** Message is safe to show to the person (never contains cell values). */
export class BudgetSheetError extends Error {}

const NOT_XLSX = "O arquivo não é uma planilha .xlsx válida. Se for .xls ou .ods, salve como .xlsx.";

const ZIP_MESSAGES: Record<ZipLimitReason, string> = {
  empty: "O arquivo está vazio.",
  too_big: "A planilha pode ter no máximo 2 MB.",
  not_zip: NOT_XLSX,
  corrupt: "O arquivo .xlsx está corrompido.",
  too_many_entries: "A planilha tem partes internas demais.",
  too_large_uncompressed: "Planilha grande demais.",
  unsupported: "O arquivo .xlsx está protegido ou usa um formato não suportado.",
};

/** Zip checks (real decompressed size, entry count) plus what makes it a macro-free workbook. */
export function validateXlsxContainer(buffer: Buffer): void {
  let entries;
  try {
    entries = inspectZipContainer(buffer, {
      maxBytes: MAX_BUDGET_FILE_BYTES,
      maxUncompressedBytes: MAX_UNCOMPRESSED_BYTES,
      maxEntries: MAX_ZIP_ENTRIES,
    });
  } catch (error) {
    if (error instanceof ZipLimitError) throw new BudgetSheetError(ZIP_MESSAGES[error.reason]);
    throw error;
  }

  const names = entries.map((entry) => entry.name.toLowerCase());
  if (names.some((name) => name.endsWith("vbaproject.bin"))) {
    throw new BudgetSheetError("Planilhas com macros não são aceitas. Salve como .xlsx comum.");
  }
  if (!names.includes("xl/workbook.xml")) throw new BudgetSheetError(NOT_XLSX);
}

function toSheetCell(value: unknown): SheetCell {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  const text = String(value);
  if (text.length > MAX_CELL_LENGTH) throw new BudgetSheetError("A planilha tem células com texto longo demais.");
  return text;
}

function trimTrailingEmpty(row: SheetCell[]): SheetCell[] {
  let end = row.length;
  while (end > 0 && (row[end - 1] === null || row[end - 1] === "")) end--;
  return row.slice(0, end);
}

/** Every sheet with its first row as header. Sheets without any data are left out. */
export async function readBudgetWorkbook(buffer: Buffer): Promise<SheetData[]> {
  validateXlsxContainer(buffer);

  let sheets: Awaited<ReturnType<typeof readXlsxFile>>;
  try {
    sheets = await readXlsxFile(buffer);
  } catch {
    throw new BudgetSheetError("Não foi possível ler a planilha. Confira se o arquivo é um .xlsx válido.");
  }

  const result: SheetData[] = [];
  for (const sheet of sheets) {
    if (sheet.data.length > MAX_ROWS + 1) throw new BudgetSheetError(`A planilha pode ter no máximo ${MAX_ROWS} linhas.`);

    const rows = sheet.data.map((row) => trimTrailingEmpty(row.map(toSheetCell)));
    const width = Math.max(0, ...rows.map((row) => row.length));
    if (width > MAX_COLUMNS) throw new BudgetSheetError(`A planilha pode ter no máximo ${MAX_COLUMNS} colunas.`);

    const [headerRow = [], ...dataRows] = rows;
    if (width === 0) continue;

    const header = Array.from({ length: width }, (_, index) => {
      const title = headerRow[index];
      return title === null || title === undefined || title === "" ? `Coluna ${columnLetter(index)}` : String(title).trim();
    });

    result.push({
      name: sheet.sheet.slice(0, 100),
      header,
      rows: dataRows.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? null)),
    });
  }

  if (result.length === 0) throw new BudgetSheetError("A planilha está vazia.");
  return result;
}
