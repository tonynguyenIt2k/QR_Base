import * as XLSX from 'xlsx';
import type {
  ColumnMapping,
  GridRow,
  ParsedSheetData,
  ParsedWorkbook,
  ProductItem,
} from '../types';
import { readFileAsArrayBuffer } from './compat';

export const MIN_SPREADSHEET_ROWS = 15;
export const TRAILING_BLANK_ROWS = 5;

export const DEFAULT_SAMPLE_ITEMS: ProductItem[] = [
  { id: 'sample-1', code: 'SP-2026-001', quantity: 3, name: 'Cáp sạc USB-C 100W' },
  { id: 'sample-2', code: 'SP-2026-002', quantity: 5, name: 'Củ sạc nhanh GaN 65W' },
  { id: 'sample-3', code: 'SP-2026-003', quantity: 2, name: 'Hub chuyển đổi 7 trong 1' },
  { id: 'sample-4', code: 'SP-2026-004', quantity: 4, name: 'Chuột không dây Silent' },
  { id: 'sample-5', code: 'SP-2026-005', quantity: 1, name: 'Bàn phím cơ Low-Profile' },
];

export function createItemId(): string {
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createBlankGridRow(): GridRow {
  return {
    id: createItemId(),
    code: '',
    quantity: '',
  };
}

export function createBlankGridRows(count = MIN_SPREADSHEET_ROWS): GridRow[] {
  return Array.from({ length: count }, () => createBlankGridRow());
}

export function isRowEmpty(row: GridRow): boolean {
  return row.code.trim() === '' && row.quantity.trim() === '';
}

export function ensureSpreadsheetRows(
  rows: GridRow[],
  minTotal = MIN_SPREADSHEET_ROWS
): GridRow[] {
  const next = [...rows];
  let lastFilledIdx = -1;
  for (let i = next.length - 1; i >= 0; i--) {
    if (!isRowEmpty(next[i])) {
      lastFilledIdx = i;
      break;
    }
  }

  const targetCount = Math.max(minTotal, lastFilledIdx + 1 + TRAILING_BLANK_ROWS);
  while (next.length < targetCount) {
    next.push(createBlankGridRow());
  }

  return next;
}

/**
 * Parses a quantity value and automatically strips any minus sign
 * (e.g. "-1" -> 1, "-2" -> 2, "−5" -> 5, "-2.0" -> 2).
 * Returns null if the input is empty, non-numeric, or zero.
 */
export function parsePositiveQuantity(raw: string | number): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return null;
    const absInt = Math.trunc(Math.abs(raw));
    return absInt > 0 ? Math.min(100000, absInt) : null;
  }

  const normalized = String(raw ?? '')
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/,/g, '')
    .replace(/\s+/g, '')
    .trim();
  if (!normalized) return null;

  const unsigned = normalized.replace(/^-+/, '');
  if (!unsigned) return null;

  const asNumber = Number(unsigned);
  if (Number.isFinite(asNumber)) {
    const absInt = Math.trunc(Math.abs(asNumber));
    return absInt > 0 ? Math.min(100000, absInt) : null;
  }

  const parsedInt = Number.parseInt(unsigned, 10);
  if (!Number.isNaN(parsedInt)) {
    const absInt = Math.abs(parsedInt);
    return absInt > 0 ? Math.min(100000, absInt) : null;
  }

  return null;
}

export function productsToGridRows(items: ProductItem[]): GridRow[] {
  const mapped: GridRow[] = items.map((item) => ({
    id: item.id || createItemId(),
    code: item.code,
    quantity: String(parsePositiveQuantity(item.quantity) ?? 1),
    name: item.name,
  }));
  return ensureSpreadsheetRows(mapped);
}

export function gridRowsToProducts(rows: GridRow[]): ProductItem[] {
  const products: ProductItem[] = [];
  for (const row of rows) {
    const code = row.code.trim();
    if (!code) continue;
    const quantity = parsePositiveQuantity(row.quantity) ?? 1;
    products.push({
      id: row.id,
      code,
      quantity,
      name: row.name,
    });
  }
  return products;
}

function normalizeHeader(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');
}

export function isLikelyHeaderText(text: string): boolean {
  const norm = normalizeHeader(text);
  return [
    'masp',
    'masanpham',
    'mahang',
    'sku',
    'code',
    'barcode',
    'mavach',
    'soluong',
    'sl',
    'qty',
    'quantity',
  ].includes(norm);
}

/**
 * Parses clipboard text copied from Excel, Google Sheets, or CSV.
 * Returns null if clipboard text is just a single scalar cell (no tabs/newlines),
 * allowing native single-cell paste to proceed untouched.
 */
export function parseClipboardMatrix(text: string): string[][] | null {
  const hasNewline = /[\r\n]/.test(text);
  const hasTab = text.includes('\t');
  if (!hasNewline && !hasTab) {
    return null;
  }

  const rawLines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  // Trim trailing empty line that Excel always appends on copy
  while (rawLines.length > 0 && rawLines[rawLines.length - 1].trim() === '') {
    rawLines.pop();
  }

  if (rawLines.length === 0) return null;

  return rawLines.map((line) => {
    if (line.includes('\t')) {
      return line.split('\t').map((cell) => cell.trim());
    }
    if (line.includes(';')) {
      return line.split(';').map((cell) => cell.trim());
    }
    if (line.includes(',')) {
      return line.split(',').map((cell) => cell.trim());
    }
    return [line.trim()];
  });
}

export async function parseExcelFile(file: File): Promise<ParsedWorkbook> {
  const buffer = await readFileAsArrayBuffer(file);
  const workbook = XLSX.read(buffer, { type: 'array' });

  const sheets: ParsedSheetData[] = workbook.SheetNames.map((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });

    const rows = rawRows
      .map((row) =>
        Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []
      )
      .filter((row) => row.some((cell) => cell.length > 0));

    return { sheetName, rows };
  }).filter((s) => s.rows.length > 0);

  if (sheets.length === 0) {
    throw new Error('File Excel không có dữ liệu hợp lệ.');
  }

  return {
    fileName: file.name,
    sheets,
  };
}

export function guessColumnMapping(sheet: ParsedSheetData): ColumnMapping {
  const firstRow = sheet.rows[0] ?? [];
  const colCount = Math.max(...sheet.rows.slice(0, 20).map((r) => r.length), 1);

  let codeCol = -1;
  let qtyCol = -1;
  let nameCol = -1;
  let matchedHeaderCount = 0;

  const codeKeywords = [
    'masp',
    'masanpham',
    'mahang',
    'sku',
    'code',
    'barcode',
    'qr',
    'mavach',
    'ma',
  ];
  const qtyKeywords = [
    'soluong',
    'sl',
    'qty',
    'quantity',
    'count',
    'so',
    'pcs',
    'tongsl',
  ];
  const nameKeywords = [
    'tensp',
    'tensanpham',
    'tenhang',
    'ten',
    'name',
    'mota',
    'ghichu',
    'product',
    'description',
  ];

  firstRow.forEach((cell, idx) => {
    const norm = normalizeHeader(cell);
    if (!norm) return;

    if (
      codeCol === -1 &&
      codeKeywords.some((kw) => norm === kw || norm.includes(kw))
    ) {
      codeCol = idx;
      matchedHeaderCount++;
      return;
    }
    if (
      qtyCol === -1 &&
      qtyKeywords.some((kw) => norm === kw || norm.includes(kw))
    ) {
      qtyCol = idx;
      matchedHeaderCount++;
      return;
    }
    if (
      nameCol === -1 &&
      nameKeywords.some((kw) => norm === kw || norm.includes(kw))
    ) {
      nameCol = idx;
      matchedHeaderCount++;
    }
  });

  let hasHeader = matchedHeaderCount > 0;
  if (!hasHeader && sheet.rows.length > 1) {
    const r0c1 = firstRow[1] ?? '';
    const r1c1 = sheet.rows[1]?.[1] ?? '';
    if (
      r0c1 &&
      Number.isNaN(Number(r0c1)) &&
      r1c1 &&
      !Number.isNaN(Number(r1c1))
    ) {
      hasHeader = true;
    }
  }

  if (codeCol === -1) codeCol = 0;
  if (qtyCol === -1) {
    if (colCount > 1) {
      const dataStart = hasHeader ? 1 : 0;
      const sampleRows = sheet.rows.slice(dataStart, dataStart + 10);
      for (let c = 0; c < colCount; c++) {
        if (c === codeCol || c === nameCol) continue;
        const numericHits = sampleRows.filter((r) => {
          return parsePositiveQuantity(r[c] ?? '') !== null;
        }).length;
        if (numericHits > 0 && numericHits >= Math.ceil(sampleRows.length / 2)) {
          qtyCol = c;
          break;
        }
      }
      if (qtyCol === -1) {
        qtyCol = codeCol === 0 ? 1 : 0;
      }
    } else {
      qtyCol = -1;
    }
  }

  if (nameCol === -1 && colCount >= 3) {
    for (let c = 0; c < colCount; c++) {
      if (c !== codeCol && c !== qtyCol) {
        nameCol = c;
        break;
      }
    }
  }

  return {
    sheetName: sheet.sheetName,
    hasHeader,
    codeCol,
    qtyCol,
    nameCol,
  };
}

export function extractProductsFromSheet(
  sheet: ParsedSheetData,
  mapping: ColumnMapping
): ProductItem[] {
  const startIdx = mapping.hasHeader ? 1 : 0;
  const items: ProductItem[] = [];

  for (let i = startIdx; i < sheet.rows.length; i++) {
    const row = sheet.rows[i];
    const rawCode = (row[mapping.codeCol] ?? '').trim();
    if (!rawCode) continue;

    let quantity = 1;
    if (mapping.qtyCol >= 0) {
      const parsed = parsePositiveQuantity(row[mapping.qtyCol] ?? '');
      if (parsed !== null) {
        quantity = parsed;
      }
    }

    const name = mapping.nameCol >= 0 ? (row[mapping.nameCol] ?? '').trim() : '';

    items.push({
      id: createItemId(),
      code: rawCode,
      quantity,
      name: name || undefined,
    });
  }

  return items;
}

export function downloadSampleExcel(): void {
  const rows = [
    ['Mã sản phẩm', 'Số lượng'],
    ...DEFAULT_SAMPLE_ITEMS.map((item) => [item.code, item.quantity]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 22 }, { wch: 14 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'DanhSachQR');
  XLSX.writeFile(workbook, 'Mau_Danh_Sach_QR.xlsx');
}

export function exportProductsToExcel(items: ProductItem[]): void {
  const rows = [
    ['Mã sản phẩm', 'Số lượng'],
    ...items.map((item) => [item.code, item.quantity]),
  ];

  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 22 }, { wch: 14 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'DanhSachQR');
  XLSX.writeFile(
    workbook,
    `Danh_Sach_QR_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export function getExcelColumnLabel(index: number): string {
  let label = '';
  let n = index;
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}
