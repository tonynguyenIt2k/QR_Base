import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  FileSpreadsheet,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Search,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { GridRow, ProductItem } from '../types';
import {
  downloadSampleExcel,
  exportProductsToExcel,
  parseClipboardMatrix,
  parsePositiveQuantity,
} from '../utils/excel';

export type CellField = 'code' | 'quantity';

interface ProductTableProps {
  gridRows: GridRow[];
  validItems: ProductItem[];
  rowIdToValidIndex: Map<string, number>;
  activeValidIndex: number;
  currentUnit: number;
  repeatByQuantity: boolean;
  isPlaying: boolean;
  isExpanded: boolean;
  canUndo: boolean;
  statusNote: string | null;
  onDismissStatus: () => void;
  onUndo: () => void;
  onToggleExpand: () => void;
  onSelectValidIndex: (validIndex: number) => void;
  onUpdateCell: (rowIndex: number, field: CellField, value: string) => void;
  onPasteMatrix: (
    startRowIndex: number,
    startField: CellField,
    matrix: string[][]
  ) => void;
  onAddBlankRows: (count: number) => void;
  onDeleteRow: (rowIndex: number) => void;
  onClearAll: () => void;
  onLoadSample: () => void;
  onUploadFile: (file: File) => void;
  onTriggerFilePicker?: () => void;
}

export function ProductTable({
  gridRows,
  validItems,
  rowIdToValidIndex,
  activeValidIndex,
  currentUnit,
  repeatByQuantity,
  isPlaying,
  isExpanded,
  canUndo,
  statusNote,
  onDismissStatus,
  onUndo,
  onToggleExpand,
  onSelectValidIndex,
  onUpdateCell,
  onPasteMatrix,
  onAddBlankRows,
  onDeleteRow,
  onClearAll,
  onLoadSample,
  onUploadFile,
  onTriggerFilePicker,
}: ProductTableProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const activeRowRef = useRef<HTMLTableRowElement | null>(null);
  const cellRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusRef = useRef<{ rowIndex: number; field: CellField } | null>(
    null
  );

  // Auto-scroll active running QR row into view
  useEffect(() => {
    if (activeRowRef.current && isPlaying) {
      activeRowRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [activeValidIndex, isPlaying]);

  // Apply deferred focus when Enter appends a new row at the bottom
  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const { rowIndex, field } = pendingFocusRef.current;
    const el = cellRefs.current.get(`${rowIndex}-${field}`);
    if (el) {
      el.focus();
      el.select();
      pendingFocusRef.current = null;
    }
  }, [gridRows.length]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return gridRows
      .map((row, rowIndex) => ({ row, rowIndex }))
      .filter(({ row }) => {
        if (!q) return true;
        return row.code.toLowerCase().includes(q);
      });
  }, [gridRows, searchQuery]);

  const totalQuantity = useMemo(
    () => validItems.reduce((sum, item) => sum + Math.max(1, item.quantity), 0),
    [validItems]
  );

  const registerCellRef = (
    rowIndex: number,
    field: CellField,
    el: HTMLInputElement | null
  ) => {
    const key = `${rowIndex}-${field}`;
    if (el) {
      cellRefs.current.set(key, el);
    } else {
      cellRefs.current.delete(key);
    }
  };

  const focusCell = (rowIndex: number, field: CellField) => {
    const el = cellRefs.current.get(`${rowIndex}-${field}`);
    if (el) {
      el.focus();
      el.select();
    } else if (rowIndex >= gridRows.length) {
      pendingFocusRef.current = { rowIndex, field };
      onAddBlankRows(5);
    }
  };

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    field: CellField
  ) => {
    if (searchQuery.trim() !== '') return;

    if (e.key === 'Enter') {
      e.preventDefault();
      focusCell(rowIndex + 1, field);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusCell(rowIndex + 1, field);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (rowIndex > 0) {
        focusCell(rowIndex - 1, field);
      }
    }
  };

  const handleCellPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    rowIndex: number,
    field: CellField
  ) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;

    const matrix = parseClipboardMatrix(text);
    if (!matrix) {
      if (field === 'quantity') {
        const parsed = parsePositiveQuantity(text);
        if (parsed !== null) {
          e.preventDefault();
          onUpdateCell(rowIndex, 'quantity', String(parsed));
        }
      }
      return;
    }

    e.preventDefault();
    onPasteMatrix(rowIndex, field, matrix);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative bg-white dark:bg-[#111827] rounded-xl border transition-colors flex flex-col h-[calc(100dvh-205px)] min-h-[380px] sm:min-h-[540px] lg:h-[calc(100vh-100px)] shadow-[0_1px_2px_rgba(19,27,46,0.04)] dark:shadow-none overflow-hidden ${
        isDragging
          ? 'border-[#004ac6] dark:border-[#60a5fa] bg-[#dbe1ff]/20 dark:bg-[#1e3258]/30'
          : 'border-[#c3c6d7] dark:border-[#2a364f]'
      }`}
    >
      {/* Drag-and-drop Excel overlay */}
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#f2f3ff]/95 dark:bg-[#111827]/95 rounded-xl border-2 border-dashed border-[#004ac6] dark:border-[#60a5fa]">
          <Upload className="w-8 h-8 text-[#004ac6] dark:text-[#60a5fa] mb-2" />
          <p className="text-sm font-semibold text-[#00174b] dark:text-[#f1f5f9]">
            Thả file Excel (.xlsx, .xls, .csv) vào bảng để nạp dữ liệu
          </p>
        </div>
      )}

      {/* Card Header */}
      <div className="px-3.5 sm:px-5 py-3 sm:py-4 border-b border-[#c3c6d7] dark:border-[#2a364f] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 bg-white dark:bg-[#111827]">
        <div>
          <h1 className="font-display text-[15.5px] sm:text-[17px] font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9]">
            Bảng mã sản phẩm & số lượng
          </h1>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5 tabular-nums">
            <span>
              <strong className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">{validItems.length}</strong> mã
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#334155]">·</span>
            <span>
              Tổng <strong className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">{totalQuantity}</strong> SL
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[#c3c6d7] dark:text-[#334155]">·</span>
            <span className="hidden sm:inline">{gridRows.length} dòng sẵn</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onTriggerFilePicker && (
            <button
              type="button"
              onClick={onTriggerFilePicker}
              className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:bg-[#3b82f6] dark:hover:bg-[#2563eb] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              title="Nhập dữ liệu từ file Excel (.xlsx, .xls, .csv)"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Nhập Excel</span>
            </button>
          )}

          <button
            type="button"
            onClick={downloadSampleExcel}
            className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] hover:bg-[#f2f3ff] dark:hover:bg-[#172033] border border-[#c3c6d7]/70 sm:border-transparent hover:border-[#c3c6d7] dark:border-[#2a364f] dark:sm:border-transparent dark:hover:border-[#2a364f] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Tải file Excel mẫu (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>File mẫu</span>
          </button>

          {validItems.length > 0 && (
            <button
              type="button"
              onClick={() => exportProductsToExcel(validItems)}
              className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] hover:bg-[#f2f3ff] dark:hover:bg-[#172033] border border-[#c3c6d7]/70 sm:border-transparent hover:border-[#c3c6d7] dark:border-[#2a364f] dark:sm:border-transparent dark:hover:border-[#2a364f] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Xuất bảng hiện tại ra file Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Excel</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleExpand}
            className={`hidden lg:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isExpanded
                ? 'bg-[#004ac6] border-[#004ac6] dark:bg-[#3b82f6] dark:border-[#3b82f6] text-white hover:bg-[#003ea8]'
                : 'bg-white dark:bg-[#172033] border-[#c3c6d7] dark:border-[#2a364f] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40]'
            }`}
            title={
              isExpanded
                ? 'Thu gọn bảng để xem khung chạy QR'
                : 'Mở rộng bảng toàn chiều rộng để nhập liệu'
            }
          >
            {isExpanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Thu gọn về QR</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Mở rộng</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Search & Quick Table Actions Bar */}
      <div className="px-3.5 sm:px-5 py-2.5 bg-[#f2f3ff]/70 dark:bg-[#0f172a]/80 border-b border-[#c3c6d7]/80 dark:border-[#2a364f] space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-[#737686] dark:text-[#8494b2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã sản phẩm..."
              className="w-full h-10 sm:h-8.5 pl-8.5 pr-8 text-base sm:text-xs bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] placeholder:text-[#737686] dark:placeholder:text-[#8494b2] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6] dark:focus:border-[#60a5fa] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#737686] dark:text-[#8494b2] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] cursor-pointer"
                aria-label="Xóa lọc"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => onAddBlankRows(10)}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 h-9 sm:h-8.5 px-2.5 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Thêm 10 dòng trống vào cuối bảng"
            >
              <Plus className="w-3.5 h-3.5 text-[#004ac6] dark:text-[#60a5fa]" />
              <span>+10 dòng</span>
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 h-9 sm:h-8.5 px-2.5 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Nạp nhanh 5 mã sản phẩm mẫu"
            >
              <Table2 className="w-3.5 h-3.5 text-[#434655] dark:text-[#b6c2d9]" />
              <span>Nạp mẫu</span>
            </button>

            <button
              type="button"
              onClick={onClearAll}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 h-9 sm:h-8.5 px-2.5 text-xs font-medium text-[#434655] dark:text-[#b6c2d9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:text-[#ba1a1a] dark:hover:text-[#f87171] hover:border-[#ba1a1a]/40 dark:hover:border-[#f87171]/40 hover:bg-[#ffdad6]/30 dark:hover:bg-[#3b1518]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Xóa hết dữ liệu và mở sẵn 15 dòng trống"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Làm trống</span>
            </button>
          </div>
        </div>

        {/* Inline Paste / Undo Status Bar */}
        {statusNote && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#dbe1ff]/65 dark:bg-[#1e3258]/70 border border-[#004ac6]/25 dark:border-[#60a5fa]/30 rounded-lg text-xs text-[#00174b] dark:text-[#dbeafe]">
            <span className="min-w-0 break-words">{statusNote}</span>
            <div className="flex items-center gap-2.5 shrink-0">
              {canUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="inline-flex items-center gap-1 font-semibold text-[#004ac6] dark:text-[#93c5fd] hover:text-[#00174b] dark:hover:text-white underline underline-offset-2 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Hoàn tác</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDismissStatus}
                className="p-1 text-[#003ea8] dark:text-[#93c5fd] hover:text-[#00174b] dark:hover:text-white cursor-pointer"
                aria-label="Đóng thông báo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Built-in Excel-like 2-Column Spreadsheet Grid */}
      <div className="flex-1 overflow-y-auto table-scroll">
        <table className="w-full text-left border-collapse table-fixed">
          <thead className="sticky top-0 z-10 bg-[#f2f3ff] dark:bg-[#172033] border-b border-[#c3c6d7] dark:border-[#2a364f] text-[11px] font-semibold uppercase tracking-wider text-[#434655] dark:text-[#b6c2d9] select-none">
            <tr>
              <th className="w-9 sm:w-11 py-2.5 text-center border-r border-[#c3c6d7]/70 dark:border-[#2a364f] font-mono text-[#737686] dark:text-[#8494b2]">
                #
              </th>
              <th className="py-2.5 px-2.5 sm:px-3 border-r border-[#c3c6d7]/70 dark:border-[#2a364f]">
                <span className="hidden sm:inline font-mono text-[#737686] dark:text-[#8494b2] mr-1.5">A</span>
                <span>Mã sản phẩm</span>
              </th>
              <th className="w-20 sm:w-32 py-2.5 px-2 sm:px-3 text-right border-r border-[#c3c6d7]/70 dark:border-[#2a364f]">
                <span className="hidden sm:inline font-mono text-[#737686] dark:text-[#8494b2] mr-1.5">B</span>
                <span className="sm:hidden">SL</span>
                <span className="hidden sm:inline">Số lượng</span>
              </th>
              <th className="hidden sm:table-cell w-24 py-2.5 px-3 text-right border-r border-[#c3c6d7]/70 dark:border-[#2a364f]">
                Tiến độ
              </th>
              <th className="w-10 py-2.5" aria-label="Xóa dòng" />
            </tr>
          </thead>

          <tbody className="divide-y divide-[#c3c6d7]/55 dark:divide-[#1f2a40] text-sm">
            {filteredRows.map(({ row, rowIndex }) => {
              const validIdx = rowIdToValidIndex.get(row.id);
              const hasCode = validIdx !== undefined;
              const isActive = hasCode && validIdx === activeValidIndex;
              const isDone = hasCode && validIdx < activeValidIndex;

              const safeQty = parsePositiveQuantity(row.quantity) ?? 1;

              const progressText = !hasCode
                ? '—'
                : repeatByQuantity
                  ? isActive
                    ? `${Math.min(currentUnit, safeQty)}/${safeQty}`
                    : isDone
                      ? `${safeQty}/${safeQty}`
                      : `0/${safeQty}`
                  : isActive
                    ? 'Đang chạy'
                    : isDone
                      ? 'Xong'
                      : 'Chờ';

              return (
                <tr
                  key={row.id}
                  ref={isActive ? activeRowRef : null}
                  className={`group transition-colors ${
                    isActive
                      ? 'bg-[#dbe1ff]/45 dark:bg-[#1e3258]/55'
                      : 'bg-white dark:bg-[#111827] hover:bg-[#f2f3ff]/60 dark:hover:bg-[#172033]/70'
                  }`}
                >
                  {/* Row Number */}
                  <td
                    onClick={() => {
                      if (hasCode) onSelectValidIndex(validIdx);
                    }}
                    className={`py-0 text-center border-r border-[#c3c6d7]/60 dark:border-[#1f2a40] font-mono text-xs tabular-nums select-none ${
                      hasCode ? 'cursor-pointer' : ''
                    } ${
                      isActive
                        ? 'bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] font-bold shadow-[inset_3px_0_0_#004ac6] dark:shadow-[inset_3px_0_0_#60a5fa]'
                        : isDone
                          ? 'bg-[#f2f3ff]/50 dark:bg-[#0d2b22]/50 text-[#006c49] dark:text-[#6ee7b7] font-medium'
                          : 'bg-[#faf8ff] dark:bg-[#0f172a] text-[#737686] dark:text-[#8494b2]'
                    }`}
                    title={hasCode ? 'Nhấp để nhảy tới mã QR này' : undefined}
                  >
                    {rowIndex + 1}
                  </td>

                  {/* Column A: Product Code */}
                  <td className="p-0 border-r border-[#c3c6d7]/60 dark:border-[#1f2a40]">
                    <input
                      ref={(el) => registerCellRef(rowIndex, 'code', el)}
                      type="text"
                      value={row.code}
                      onFocus={() => {
                        if (hasCode) onSelectValidIndex(validIdx);
                      }}
                      onChange={(e) =>
                        onUpdateCell(rowIndex, 'code', e.target.value)
                      }
                      onKeyDown={(e) => handleCellKeyDown(e, rowIndex, 'code')}
                      onPaste={(e) => handleCellPaste(e, rowIndex, 'code')}
                      placeholder={
                        rowIndex === 0 && validItems.length === 0
                          ? 'Gõ hoặc dán mã SP...'
                          : ''
                      }
                      aria-label={`Mã sản phẩm dòng ${rowIndex + 1}`}
                      className={`w-full h-11 sm:h-10 px-2.5 sm:px-3 bg-transparent font-mono text-base sm:text-[13px] focus:bg-white dark:focus:bg-[#172033] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563eb] dark:focus:ring-[#60a5fa] placeholder:font-sans placeholder:text-xs placeholder:text-[#737686]/60 dark:placeholder:text-[#8494b2]/60 ${
                        isActive
                          ? 'text-[#003ea8] dark:text-[#93c5fd] font-semibold'
                          : 'text-[#131b2e] dark:text-[#f1f5f9] font-medium'
                      }`}
                    />
                  </td>

                  {/* Column B: Quantity */}
                  <td className="p-0 border-r border-[#c3c6d7]/60 dark:border-[#1f2a40]">
                    <input
                      ref={(el) => registerCellRef(rowIndex, 'quantity', el)}
                      type="text"
                      inputMode="numeric"
                      value={row.quantity}
                      onFocus={() => {
                        if (hasCode) onSelectValidIndex(validIdx);
                      }}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/[^0-9]/g, '');
                        onUpdateCell(rowIndex, 'quantity', digitsOnly);
                      }}
                      onKeyDown={(e) =>
                        handleCellKeyDown(e, rowIndex, 'quantity')
                      }
                      onPaste={(e) => handleCellPaste(e, rowIndex, 'quantity')}
                      placeholder={hasCode ? '1' : ''}
                      aria-label={`Số lượng dòng ${rowIndex + 1}`}
                      className={`w-full h-11 sm:h-10 px-2 sm:px-3 text-right bg-transparent font-mono text-base sm:text-[13px] tabular-nums focus:bg-white dark:focus:bg-[#172033] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563eb] dark:focus:ring-[#60a5fa] placeholder:text-[#737686]/50 dark:placeholder:text-[#8494b2]/50 ${
                        isActive
                          ? 'text-[#003ea8] dark:text-[#93c5fd] font-semibold'
                          : 'text-[#131b2e] dark:text-[#f1f5f9]'
                      }`}
                    />
                  </td>

                  {/* Scan Progress (hidden on narrow mobile to keep SKU column generous) */}
                  <td
                    onClick={() => {
                      if (hasCode) onSelectValidIndex(validIdx);
                    }}
                    className={`hidden sm:table-cell py-0 px-3 text-right border-r border-[#c3c6d7]/60 dark:border-[#1f2a40] font-mono text-xs tabular-nums whitespace-nowrap select-none ${
                      hasCode ? 'cursor-pointer' : ''
                    } ${
                      isActive
                        ? 'text-[#004ac6] dark:text-[#60a5fa] font-bold'
                        : isDone
                          ? 'text-[#006c49] dark:text-[#6ee7b7] font-medium'
                          : 'text-[#737686]/60 dark:text-[#8494b2]/70'
                    }`}
                  >
                    {progressText}
                  </td>

                  {/* Delete / Clear Row */}
                  <td className="p-0 text-center">
                    <button
                      type="button"
                      onClick={() => onDeleteRow(rowIndex)}
                      className={`w-full h-11 sm:h-10 inline-flex items-center justify-center transition-colors cursor-pointer ${
                        hasCode || row.quantity !== ''
                          ? 'text-[#737686]/70 dark:text-[#8494b2]/80 hover:text-[#ba1a1a] dark:hover:text-[#f87171] hover:bg-[#ffdad6]/40 dark:hover:bg-[#3b1518]/60'
                          : 'text-transparent group-hover:text-[#737686]/50 dark:group-hover:text-[#8494b2]/50 hover:text-[#ba1a1a] dark:hover:text-[#f87171]'
                      }`}
                      title={`Xóa dòng ${rowIndex + 1}`}
                      aria-label={`Xóa dòng ${rowIndex + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}

            {filteredRows.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="py-12 text-center text-xs text-[#434655] dark:text-[#b6c2d9]"
                >
                  Không tìm thấy mã sản phẩm khớp với "{searchQuery}".
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Helper Bar */}
      <div className="px-3.5 sm:px-5 py-2.5 border-t border-[#c3c6d7] dark:border-[#2a364f] bg-[#f2f3ff]/60 dark:bg-[#0f172a]/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#434655] dark:text-[#b6c2d9]">
        <span className="sm:hidden">
          Chạm vào ô để sửa hoặc dán nhiều dòng từ Excel.
        </span>
        <span className="hidden sm:inline">
          Gõ trực tiếp hoặc nhấn <strong className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">Ctrl+V</strong> dán nhiều dòng từ Excel vào bất kỳ ô nào · Enter xuống dòng
        </span>
        {canUndo && !statusNote && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 text-[#004ac6] dark:text-[#60a5fa] hover:text-[#00174b] dark:hover:text-[#93c5fd] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Hoàn tác</span>
          </button>
        )}
      </div>
    </section>
  );
}
