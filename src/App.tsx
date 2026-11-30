import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Upload, X } from 'lucide-react';
import type {
  ActiveView,
  AutoClickProfile,
  GridRow,
  ParsedWorkbook,
  ProductItem,
  RunnerConfig,
} from './types';
import {
  createBlankGridRow,
  createBlankGridRows,
  DEFAULT_SAMPLE_ITEMS,
  ensureSpreadsheetRows,
  gridRowsToProducts,
  isLikelyHeaderText,
  MIN_SPREADSHEET_ROWS,
  parseExcelFile,
  productsToGridRows,
} from './utils/excel';
import { buildQrPayload, getTotalTicksForItem, playStepBeep } from './utils/qr';
import { AutoClickView } from './components/AutoClickView';
import { ExcelMappingModal } from './components/ExcelMappingModal';
import { FullscreenRunner } from './components/FullscreenRunner';
import { GuideView } from './components/GuideView';
import { PrintGridView } from './components/PrintGridView';
import { ProductTable, type CellField } from './components/ProductTable';
import { RunnerPanel } from './components/RunnerPanel';

const STORAGE_ITEMS_KEY = 'qrbatch_items_v1';
const STORAGE_CONFIG_KEY = 'qrbatch_config_v1';
const STORAGE_AUTOCLICK_KEY = 'qrbatch_autoclick_v1';

const DEFAULT_AUTOCLICK_PROFILE: AutoClickProfile = {
  screenWidth: 1080,
  screenHeight: 2400,
  syncWithQr: true,
  customIntervalMs: 1200,
  customTotalClicks: 15,
  startDelayMs: 3000,
  offsetAfterQrMs: 250,
  randomJitterPx: 3,
  points: [
    {
      id: 'tap-default-1',
      label: 'Nút Xác nhận',
      xPercent: 50,
      yPercent: 86,
      holdMs: 60,
      afterDelayMs: 0,
    },
  ],
};

const DEFAULT_CONFIG: RunnerConfig = {
  intervalMs: 1200,
  rowStep: 1,
  repeatByQuantity: true,
  qtyStep: 1,
  blankFlashMs: 150,
  formatMode: 'code_only',
  delimiter: '|',
  loop: false,
  beepEnabled: true,
  qrSize: 250,
  errorCorrection: 'M',
};

function loadInitialGridRows(): GridRow[] {
  try {
    const raw = localStorage.getItem(STORAGE_ITEMS_KEY);
    if (!raw) return productsToGridRows(DEFAULT_SAMPLE_ITEMS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return createBlankGridRows(MIN_SPREADSHEET_ROWS);
      }
      return productsToGridRows(parsed as ProductItem[]);
    }
  } catch {
    // Fallback to default sample with trailing blank rows
  }
  return productsToGridRows(DEFAULT_SAMPLE_ITEMS);
}

function loadInitialConfig(): RunnerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch {
    // Fallback to default config
  }
  return DEFAULT_CONFIG;
}

function loadInitialAutoClickProfile(): AutoClickProfile {
  try {
    const raw = localStorage.getItem(STORAGE_AUTOCLICK_KEY);
    if (!raw) return DEFAULT_AUTOCLICK_PROFILE;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.points) && parsed.points.length > 0) {
      return { ...DEFAULT_AUTOCLICK_PROFILE, ...parsed };
    }
  } catch {
    // Fallback to default profile
  }
  return DEFAULT_AUTOCLICK_PROFILE;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('runner');
  const [gridRows, setGridRows] = useState<GridRow[]>(loadInitialGridRows);
  const [previousGridRows, setPreviousGridRows] = useState<GridRow[] | null>(
    null
  );
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isTableExpanded, setIsTableExpanded] = useState(false);

  const [config, setConfig] = useState<RunnerConfig>(loadInitialConfig);
  const [autoClickProfile, setAutoClickProfile] = useState<AutoClickProfile>(
    loadInitialAutoClickProfile
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [tickIndex, setTickIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBlankFlash, setIsBlankFlash] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [pendingWorkbook, setPendingWorkbook] = useState<ParsedWorkbook | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const flashTimeoutRef = useRef<number | null>(null);

  // Derive valid non-empty products for QR runner, print grid, and Excel export
  const validItems = useMemo(() => gridRowsToProducts(gridRows), [gridRows]);

  const rowIdToValidIndex = useMemo(() => {
    const map = new Map<string, number>();
    validItems.forEach((item, idx) => {
      map.set(item.id, idx);
    });
    return map;
  }, [validItems]);

  // Persist filled items and runner settings locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(validItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [validItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_AUTOCLICK_KEY,
        JSON.stringify(autoClickProfile)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [autoClickProfile]);

  const safeIndex =
    validItems.length > 0 ? Math.min(activeIndex, validItems.length - 1) : 0;
  const activeItem = validItems.length > 0 ? validItems[safeIndex] : null;

  const activeItemTotalTicks = activeItem
    ? getTotalTicksForItem(
        activeItem.quantity,
        config.repeatByQuantity,
        config.qtyStep
      )
    : 1;
  const safeTickIndex = Math.min(
    tickIndex,
    Math.max(0, activeItemTotalTicks - 1)
  );

  const currentUnit = activeItem
    ? config.repeatByQuantity
      ? Math.min(activeItem.quantity, (safeTickIndex + 1) * config.qtyStep)
      : Math.max(1, activeItem.quantity)
    : 1;

  const qrPayload = useMemo(() => {
    if (!activeItem) return '';
    return buildQrPayload(
      activeItem,
      config.formatMode,
      config.delimiter,
      currentUnit
    );
  }, [activeItem, config.formatMode, config.delimiter, currentUnit]);

  const { overallStepCurrent, overallStepTotal } = useMemo(() => {
    if (validItems.length === 0) {
      return { overallStepCurrent: 0, overallStepTotal: 0 };
    }
    const stride = Math.max(1, config.rowStep);
    const startOffset = safeIndex % stride;
    let total = 0;
    let current = 0;

    for (let i = startOffset; i < validItems.length; i += stride) {
      const ticks = getTotalTicksForItem(
        validItems[i].quantity,
        config.repeatByQuantity,
        config.qtyStep
      );
      if (i < safeIndex) {
        current += ticks;
      } else if (i === safeIndex) {
        current += safeTickIndex + 1;
      }
      total += ticks;
    }

    return { overallStepCurrent: current, overallStepTotal: total };
  }, [
    validItems,
    safeIndex,
    safeTickIndex,
    config.rowStep,
    config.repeatByQuantity,
    config.qtyStep,
  ]);

  const triggerBlankFlash = useCallback(() => {
    if (config.blankFlashMs <= 0) return;
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    const flashDuration = Math.min(
      config.blankFlashMs,
      Math.max(60, config.intervalMs - 80)
    );
    setIsBlankFlash(true);
    flashTimeoutRef.current = window.setTimeout(() => {
      setIsBlankFlash(false);
      flashTimeoutRef.current = null;
    }, flashDuration);
  }, [config.blankFlashMs, config.intervalMs]);

  useEffect(() => {
    return () => {
      if (flashTimeoutRef.current !== null) {
        window.clearTimeout(flashTimeoutRef.current);
      }
    };
  }, []);

  const stepNext = useCallback(
    (fromAuto = false) => {
      if (validItems.length === 0) {
        setIsPlaying(false);
        return;
      }

      const item = validItems[safeIndex];
      const totalTicks = getTotalTicksForItem(
        item.quantity,
        config.repeatByQuantity,
        config.qtyStep
      );

      if (safeTickIndex + 1 < totalTicks) {
        setTickIndex(safeTickIndex + 1);
        triggerBlankFlash();
        if (config.beepEnabled) playStepBeep(false);
        return;
      }

      const nextIdx = safeIndex + Math.max(1, config.rowStep);
      if (nextIdx < validItems.length) {
        const sameCode = validItems[nextIdx].code === item.code;
        setActiveIndex(nextIdx);
        setTickIndex(0);
        if (sameCode) triggerBlankFlash();
        if (config.beepEnabled) playStepBeep(true);
        return;
      }

      if (config.loop) {
        setActiveIndex(0);
        setTickIndex(0);
        if (validItems[0].code === item.code) triggerBlankFlash();
        if (config.beepEnabled) playStepBeep(true);
        return;
      }

      if (fromAuto) {
        setIsPlaying(false);
      }
    },
    [
      validItems,
      safeIndex,
      safeTickIndex,
      config.repeatByQuantity,
      config.qtyStep,
      config.rowStep,
      config.loop,
      config.beepEnabled,
      triggerBlankFlash,
    ]
  );

  const stepPrev = useCallback(() => {
    if (validItems.length === 0) return;

    if (safeTickIndex > 0) {
      setTickIndex(safeTickIndex - 1);
      return;
    }

    if (safeIndex > 0) {
      const prevIdx = Math.max(0, safeIndex - Math.max(1, config.rowStep));
      const prevTicks = getTotalTicksForItem(
        validItems[prevIdx].quantity,
        config.repeatByQuantity,
        config.qtyStep
      );
      setActiveIndex(prevIdx);
      setTickIndex(Math.max(0, prevTicks - 1));
    }
  }, [
    validItems,
    safeIndex,
    safeTickIndex,
    config.rowStep,
    config.repeatByQuantity,
    config.qtyStep,
  ]);

  const jumpProductNext = useCallback(() => {
    if (validItems.length === 0) return;
    const nextIdx = safeIndex + Math.max(1, config.rowStep);
    if (nextIdx < validItems.length) {
      setActiveIndex(nextIdx);
      setTickIndex(0);
    } else if (config.loop) {
      setActiveIndex(0);
      setTickIndex(0);
    }
  }, [validItems.length, safeIndex, config.rowStep, config.loop]);

  const jumpProductPrev = useCallback(() => {
    if (validItems.length === 0) return;
    const prevIdx = Math.max(0, safeIndex - Math.max(1, config.rowStep));
    setActiveIndex(prevIdx);
    setTickIndex(0);
  }, [validItems.length, safeIndex, config.rowStep]);

  const handleRestart = useCallback(() => {
    setActiveIndex(0);
    setTickIndex(0);
    setIsBlankFlash(false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (validItems.length === 0) return;
    setIsPlaying((prev) => {
      if (!prev) {
        const atLastProduct =
          safeIndex + Math.max(1, config.rowStep) >= validItems.length;
        const atLastTick = safeTickIndex + 1 >= activeItemTotalTicks;
        if (atLastProduct && atLastTick && !config.loop) {
          setActiveIndex(0);
          setTickIndex(0);
        }
        if (config.beepEnabled) playStepBeep(true);
      }
      return !prev;
    });
  }, [
    validItems.length,
    safeIndex,
    safeTickIndex,
    activeItemTotalTicks,
    config.rowStep,
    config.loop,
    config.beepEnabled,
  ]);

  // Auto-runner interval timer
  useEffect(() => {
    if (!isPlaying || validItems.length === 0) return;

    const timer = window.setTimeout(() => {
      stepNext(true);
    }, config.intervalMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, validItems.length, config.intervalMs, stepNext]);

  // Keyboard shortcuts (Space, ArrowLeft, ArrowRight, R, F, Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
        return;
      }

      if (
        isTypingField ||
        pendingWorkbook ||
        activeView !== 'runner' ||
        isTableExpanded
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepNext(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPrev();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRestart();
      } else if ((e.key === 'f' || e.key === 'F') && validItems.length > 0) {
        e.preventDefault();
        setIsFullscreen((v) => !v);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isFullscreen,
    pendingWorkbook,
    activeView,
    isTableExpanded,
    validItems.length,
    handleTogglePlay,
    stepNext,
    stepPrev,
    handleRestart,
  ]);

  // Spreadsheet cell update handler
  const handleUpdateCell = useCallback(
    (rowIndex: number, field: CellField, value: string) => {
      setGridRows((prev) => {
        const next = prev.map((row, idx) => {
          if (idx !== rowIndex) return row;
          if (field === 'code') {
            const trimmed = value.trim();
            return {
              ...row,
              code: value,
              // Auto-default quantity to "1" when user types a code into a blank row
              quantity:
                trimmed.length > 0 && row.quantity.trim() === ''
                  ? '1'
                  : row.quantity,
            };
          }
          return {
            ...row,
            quantity: value,
          };
        });
        return ensureSpreadsheetRows(next);
      });
    },
    []
  );

  // Direct Ctrl+V multi-row / multi-column paste handler into any cell
  const handlePasteMatrix = useCallback(
    (startRowIndex: number, startField: CellField, rawMatrix: string[][]) => {
      let matrix = rawMatrix;

      // Skip obvious header row when pasting at row 0
      if (
        startRowIndex === 0 &&
        matrix.length > 1 &&
        isLikelyHeaderText(matrix[0][0] ?? '')
      ) {
        matrix = matrix.slice(1);
      }

      if (matrix.length === 0) return;

      setPreviousGridRows(gridRows);

      setGridRows((prev) => {
        const next = [...prev];
        const neededLength = startRowIndex + matrix.length;
        while (next.length < neededLength) {
          next.push(createBlankGridRow());
        }

        matrix.forEach((cols, offset) => {
          const targetIdx = startRowIndex + offset;
          const existing = next[targetIdx];

          if (startField === 'code') {
            const pastedCode = (cols[0] ?? '').trim();
            const pastedQtyRaw = (cols[1] ?? '').replace(/,/g, '').trim();
            const parsedQty = Number.parseInt(pastedQtyRaw, 10);
            const hasValidQty = !Number.isNaN(parsedQty) && parsedQty > 0;

            next[targetIdx] = {
              ...existing,
              code: pastedCode,
              quantity: hasValidQty
                ? String(parsedQty)
                : pastedCode
                  ? existing.quantity.trim() || '1'
                  : existing.quantity,
            };
          } else {
            // Pasting directly into Quantity column
            const rawVal = (cols[0] ?? '').replace(/[^0-9]/g, '');
            next[targetIdx] = {
              ...existing,
              quantity: rawVal,
            };
          }
        });

        return ensureSpreadsheetRows(next);
      });

      setStatusNote(
        `Đã dán ${matrix.length} dòng từ clipboard vào bảng (từ dòng ${startRowIndex + 1}).`
      );
    },
    [gridRows]
  );

  const handleAddBlankRows = useCallback((count: number) => {
    setGridRows((prev) => [...prev, ...createBlankGridRows(count)]);
  }, []);

  const handleDeleteRow = useCallback((rowIndex: number) => {
    setGridRows((prev) => {
      const next = prev.filter((_, idx) => idx !== rowIndex);
      return ensureSpreadsheetRows(next);
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setPreviousGridRows(gridRows);
    setIsPlaying(false);
    setGridRows(createBlankGridRows(MIN_SPREADSHEET_ROWS));
    setActiveIndex(0);
    setTickIndex(0);
    setStatusNote(`Đã làm trống bảng với ${MIN_SPREADSHEET_ROWS} dòng sẵn sàng nhập.`);
  }, [gridRows]);

  const handleLoadSample = useCallback(() => {
    setPreviousGridRows(gridRows);
    setIsPlaying(false);
    setGridRows(productsToGridRows(DEFAULT_SAMPLE_ITEMS));
    setActiveIndex(0);
    setTickIndex(0);
    setStatusNote('Đã nạp 5 mã sản phẩm mẫu kèm dòng trống sẵn ở dưới.');
  }, [gridRows]);

  const handleUndo = useCallback(() => {
    if (!previousGridRows) return;
    setGridRows(previousGridRows);
    setPreviousGridRows(null);
    setStatusNote(null);
  }, [previousGridRows]);

  // Excel file upload handler
  const handleExcelFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    const validExtensions = /\.(xlsx|xls|csv)$/i;
    if (!validExtensions.test(file.name)) {
      setErrorMessage(
        'Định dạng tệp không hỗ trợ. Vui lòng chọn file Excel (.xlsx, .xls) hoặc .csv.'
      );
      return;
    }

    try {
      const workbook = await parseExcelFile(file);
      setIsPlaying(false);
      setPendingWorkbook(workbook);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Không thể đọc file Excel. Vui lòng kiểm tra lại định dạng tệp.'
      );
    }
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleExcelFile(file);
    }
    e.target.value = '';
  };

  const handleTriggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleConfirmImport = (
    importedItems: ProductItem[],
    mode: 'replace' | 'append'
  ) => {
    setPreviousGridRows(gridRows);

    if (mode === 'replace') {
      setGridRows(productsToGridRows(importedItems));
      setActiveIndex(0);
      setTickIndex(0);
    } else {
      const merged = [...validItems, ...importedItems];
      setGridRows(productsToGridRows(merged));
    }

    setIsPlaying(false);
    setPendingWorkbook(null);
    setActiveView('runner');
    setStatusNote(`Đã nhập ${importedItems.length} mã sản phẩm từ file Excel.`);
  };

  const handleUpdateConfig = (patch: Partial<RunnerConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateAutoClickProfile = (patch: Partial<AutoClickProfile>) => {
    setAutoClickProfile((prev) => ({ ...prev, ...patch }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Hidden Global Excel File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('runner')}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            QRBatch
          </button>

          <nav
            aria-label="Điều hướng chính"
            className="flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveView('runner')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'runner'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Trình chạy QR
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('print');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'print'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              In lưới QR
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('autoclick');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'autoclick'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Auto Click APK
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('guide');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'guide'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Hướng dẫn
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleTriggerFilePicker}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Nhập file Excel</span>
            </button>
          </div>
        </div>
      </header>

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="no-print max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="p-1 text-red-500 hover:text-red-800 rounded"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
        {activeView === 'runner' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Side (or Full Width when Expanded): Built-in 2-Column Excel Spreadsheet */}
            <div
              className={
                isTableExpanded
                  ? 'lg:col-span-12'
                  : 'lg:col-span-5 xl:col-span-5'
              }
            >
              <ProductTable
                gridRows={gridRows}
                validItems={validItems}
                rowIdToValidIndex={rowIdToValidIndex}
                activeValidIndex={safeIndex}
                currentUnit={currentUnit}
                repeatByQuantity={config.repeatByQuantity}
                isPlaying={isPlaying}
                isExpanded={isTableExpanded}
                canUndo={previousGridRows !== null}
                statusNote={statusNote}
                onDismissStatus={() => setStatusNote(null)}
                onUndo={handleUndo}
                onToggleExpand={() => {
                  setIsTableExpanded((prev) => {
                    if (!prev) setIsPlaying(false);
                    return !prev;
                  });
                }}
                onSelectValidIndex={(validIdx) => {
                  setActiveIndex(validIdx);
                  setTickIndex(0);
                }}
                onUpdateCell={handleUpdateCell}
                onPasteMatrix={handlePasteMatrix}
                onAddBlankRows={handleAddBlankRows}
                onDeleteRow={handleDeleteRow}
                onClearAll={handleClearAll}
                onLoadSample={handleLoadSample}
                onUploadFile={handleExcelFile}
              />
            </div>

            {/* Right Side: QR Runner & Step/Jump Settings (hidden while spreadsheet is expanded) */}
            {!isTableExpanded && (
              <div className="lg:col-span-7 xl:col-span-7">
                <RunnerPanel
                  items={validItems}
                  activeItem={activeItem}
                  activeIndex={safeIndex}
                  currentUnit={currentUnit}
                  qrPayload={qrPayload}
                  isPlaying={isPlaying}
                  isBlankFlash={isBlankFlash}
                  overallStepCurrent={overallStepCurrent}
                  overallStepTotal={overallStepTotal}
                  config={config}
                  onUpdateConfig={handleUpdateConfig}
                  onTogglePlay={handleTogglePlay}
                  onStepNext={() => stepNext(false)}
                  onStepPrev={stepPrev}
                  onJumpProductNext={jumpProductNext}
                  onJumpProductPrev={jumpProductPrev}
                  onRestart={handleRestart}
                  onOpenFullscreen={() => setIsFullscreen(true)}
                />
              </div>
            )}
          </div>
        )}

        {activeView === 'print' && (
          <PrintGridView items={validItems} config={config} />
        )}

        {activeView === 'autoclick' && (
          <AutoClickView
            profile={autoClickProfile}
            runnerConfig={config}
            qrBatchTotalSteps={overallStepTotal}
            qrBatchProductCount={validItems.length}
            onUpdateProfile={handleUpdateAutoClickProfile}
          />
        )}

        {activeView === 'guide' && (
          <GuideView
            onTriggerFilePicker={handleTriggerFilePicker}
            onGoToRunner={() => setActiveView('runner')}
          />
        )}
      </main>

      {/* Excel Sheet & Column Mapping Modal */}
      {pendingWorkbook && (
        <ExcelMappingModal
          workbook={pendingWorkbook}
          onConfirm={handleConfirmImport}
          onClose={() => setPendingWorkbook(null)}
        />
      )}

      {/* Fullscreen High-Contrast Scanner Mode */}
      {isFullscreen && activeItem && (
        <FullscreenRunner
          activeItem={activeItem}
          activeIndex={safeIndex}
          totalItems={validItems.length}
          currentUnit={currentUnit}
          qrPayload={qrPayload}
          isPlaying={isPlaying}
          isBlankFlash={isBlankFlash}
          overallStepCurrent={overallStepCurrent}
          overallStepTotal={overallStepTotal}
          config={config}
          onTogglePlay={handleTogglePlay}
          onStepPrev={stepPrev}
          onStepNext={() => stepNext(false)}
          onRestart={handleRestart}
          onClose={() => setIsFullscreen(false)}
        />
      )}
    </div>
  );
}
