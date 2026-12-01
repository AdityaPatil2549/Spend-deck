import { normalizeSpreadsheetMatrix, parseDelimitedText } from './tabularImport';

export interface LoadedWorkbookData {
  fileName: string;
  fileType: 'csv' | 'excel';
  sheetNames: string[];
  sheets: Record<string, string[][]>;
}

const EXCEL_EXT_RE = /\.(xlsx|xls|ods|xlsm)$/i;

/**
 * Parse an uploaded CSV, TSV, or Excel (.xlsx/.xls/.ods) file client-side
 * into normalized 2D string matrices per sheet.
 */
export async function loadSpreadsheetFile(file: File): Promise<LoadedWorkbookData> {
  if (EXCEL_EXT_RE.test(file.name)) {
    const XLSX = await import('xlsx');
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true,
      raw: false,
    });

    const sheets: Record<string, string[][]> = {};
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const rawGrid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
        raw: true,
      });
      sheets[sheetName] = normalizeSpreadsheetMatrix(rawGrid);
    }

    return {
      fileName: file.name,
      fileType: 'excel',
      sheetNames: workbook.SheetNames,
      sheets,
    };
  }

  const text = await file.text();
  const matrix = parseDelimitedText(text);
  return {
    fileName: file.name,
    fileType: 'csv',
    sheetNames: ['Sheet1'],
    sheets: { Sheet1: matrix },
  };
}
