import { normalizeSpreadsheetMatrix, parseDelimitedText } from './tabularImport';

export interface LoadedWorkbookData {
  fileName: string;
  fileType: 'csv' | 'excel';
  sheetNames: string[];
  sheets: Record<string, string[][]>;
}

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB client-side guard against zip bombs / DoS
export const MAX_ZIP_UNCOMPRESSED_BYTES = 20 * 1024 * 1024; // 20 MB max expanded XML budget for .xlsx/.ods
export const MAX_ZIP_ENTRIES = 150;
export const MAX_IMPORT_SHEETS = 10;
export const MAX_IMPORT_ROWS = 5_000;

const EXCEL_EXT_RE = /\.(xlsx|xls|ods|xlsm)$/i;
const CSV_EXT_RE = /\.(csv|tsv|txt)$/i;

/**
 * Inspect ZIP Central Directory / Local File Headers on OOXML/ODS buffers before passing to `xlsx`
 * to neutralize ZIP bombs and non-spreadsheet polyglots without relying on external ZIP decoders.
 */
export function inspectExcelBufferSafety(buffer: ArrayBuffer): void {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < 4) {
    throw new Error('Spreadsheet file is empty or corrupted.');
  }

  // Legacy BIFF .xls starts with OLE2 Compound File header (D0 CF 11 E0)
  const isOle2 =
    bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  if (isOle2) return;

  // Modern .xlsx/.xlsm/.ods are ZIP archives starting with PK\x03\x04
  const isZip =
    bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!isZip) {
    throw new Error('Invalid Excel archive header.');
  }

  // Locate End of Central Directory (PK\x05\x06) scanning backwards from tail
  const view = new DataView(buffer);
  const searchFloor = Math.max(0, bytes.byteLength - 65_557);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= searchFloor; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Malformed spreadsheet ZIP directory.');
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  if (entryCount > MAX_ZIP_ENTRIES) {
    throw new Error('Spreadsheet archive contains too many entries.');
  }

  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (cdOffset + cdSize > bytes.byteLength) {
    throw new Error('Corrupted spreadsheet archive bounds.');
  }

  let cursor = cdOffset;
  let totalUncompressed = 0;
  for (let idx = 0; idx < entryCount && cursor + 46 <= cdOffset + cdSize; idx += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES) {
      throw new Error('Spreadsheet expands beyond the 20 MB safety threshold.');
    }
    cursor += 46 + nameLen + extraLen + commentLen;
  }
}

/**
 * Parse an uploaded CSV, TSV, or Excel (.xlsx/.xls/.ods) file client-side
 * into normalized 2D string matrices per sheet with strict size/row/formula bounds.
 */
export async function loadSpreadsheetFile(file: File): Promise<LoadedWorkbookData> {
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new Error('File exceeds the 5 MB safety limit. Split your statement into smaller ranges.');
  }

  const isExcel = EXCEL_EXT_RE.test(file.name);
  const isCsv = CSV_EXT_RE.test(file.name);
  if (!isExcel && !isCsv) {
    throw new Error('Unsupported file format. Please upload a CSV, TSV, TXT, or Excel file.');
  }

  if (isExcel) {
    const buffer = await file.arrayBuffer();
    inspectExcelBufferSafety(buffer);

    const XLSX = await import('xlsx');
    const workbook = XLSX.read(buffer, {
      type: 'array',
      cellDates: true,
      raw: false,
      cellFormula: false,
      cellHTML: false,
      cellNF: false,
      bookVBA: false,
      sheetRows: MAX_IMPORT_ROWS,
    });

    const boundedSheetNames = workbook.SheetNames.slice(0, MAX_IMPORT_SHEETS).filter(
      (name) => name !== '__proto__' && name !== 'constructor' && name !== 'prototype'
    );
    const sheets: Record<string, string[][]> = Object.create(null) as Record<string, string[][]>;

    for (const sheetName of boundedSheetNames) {
      const sheet = Object.prototype.hasOwnProperty.call(workbook.Sheets, sheetName)
        ? workbook.Sheets[sheetName]
        : undefined;
      if (!sheet) continue;
      const rawGrid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
        raw: true,
      });
      sheets[sheetName] = normalizeSpreadsheetMatrix(rawGrid.slice(0, MAX_IMPORT_ROWS));
    }

    return {
      fileName: file.name,
      fileType: 'excel',
      sheetNames: boundedSheetNames,
      sheets,
    };
  }

  const text = await file.text();
  const matrix = parseDelimitedText(text).slice(0, MAX_IMPORT_ROWS);
  return {
    fileName: file.name,
    fileType: 'csv',
    sheetNames: ['Sheet1'],
    sheets: { Sheet1: matrix },
  };
}
