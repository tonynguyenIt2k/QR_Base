export interface ProductItem {
  id: string;
  code: string;
  quantity: number;
  name?: string;
}

export interface GridRow {
  id: string;
  code: string;
  /** Stored as string so empty rows stay visually blank until edited */
  quantity: string;
  name?: string;
}

export type QrFormatMode = 'code_only' | 'code_qty' | 'code_seq';
export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
export type ActiveView = 'runner' | 'sessions' | 'print' | 'autoclick' | 'account' | 'guide';

export interface TapPoint {
  id: string;
  label: string;
  /** Horizontal position as percentage of screen width (0..100) */
  xPercent: number;
  /** Vertical position as percentage of screen height (0..100) */
  yPercent: number;
  /** Press hold duration in milliseconds */
  holdMs: number;
  /** Delay after this tap before next tap in same cycle (ms) */
  afterDelayMs: number;
}

export interface AutoClickProfile {
  screenWidth: number;
  screenHeight: number;
  syncWithQr: boolean;
  customIntervalMs: number;
  customTotalClicks: number;
  startDelayMs: number;
  offsetAfterQrMs: number;
  randomJitterPx: number;
  points: TapPoint[];
}

export interface RunnerConfig {
  /** Time per QR step in milliseconds (e.g. 1200 = 1.2s) */
  intervalMs: number;
  /** Number of product rows to advance when moving to the next product */
  rowStep: number;
  /** Repeat QR code for each product based on its quantity */
  repeatByQuantity: boolean;
  /** Quantity units advanced per tick when repeatByQuantity is enabled */
  qtyStep: number;
  /** Brief white separator flash in ms between ticks so scanners re-trigger */
  blankFlashMs: number;
  /** How the QR string payload is formatted */
  formatMode: QrFormatMode;
  /** Separator character for code_qty or code_seq modes */
  delimiter: string;
  /** Loop back to start when reaching the end */
  loop: boolean;
  /** Play subtle audio beep on each QR step */
  beepEnabled: boolean;
  /** QR display size in pixels */
  qrSize: number;
  /** QR error correction level */
  errorCorrection: ErrorCorrectionLevel;
}

export interface ParsedSheetData {
  sheetName: string;
  rows: string[][];
}

export interface ParsedWorkbook {
  fileName: string;
  sheets: ParsedSheetData[];
}

export interface ColumnMapping {
  sheetName: string;
  hasHeader: boolean;
  codeCol: number;
  qtyCol: number;
  nameCol: number; // -1 means none
}
