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
      // Single cell scalar paste — let browser handle normally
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
      className={`relative bg-white rounded-xl border transition-colors flex flex-col min-h-[560px] lg:h-[calc(100vh-116px)] ${
        isDragging ? 'border-blue-600 bg-blue-50/30' : 'border-slate-200'
      }`}
    >
      {/* Drag-and-drop Excel overlay */}
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-blue-50/92 rounded-xl border-2 border-dashed border-blue-600">
          <Upload className="w-8 h-8 text-blue-700 mb-2" />
          <p className="text-sm font-semibold text-blue-900">
            Thả file Excel (.xlsx, .xls, .csv) vào bảng để nạp dữ liệu
          </p>
        </div>
      )}

      {/* Header & Toolbar */}
      <div className="px-4 sm:px-5 pt-4 pb-3.5 border-b border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-900">
              Bảng mã sản phẩm & số lượng
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
              <span>
                <strong className="font-mono text-slate-800">{validItems.length}</strong> mã hợp lệ
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Tổng <strong className="font-mono text-slate-800">{totalQuantity}</strong> SL
              </span>
              <span aria-hidden="true">·</span>
              <span>{gridRows.length} dòng sẵn</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={downloadSampleExcel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
              title="Tải file Excel mẫu (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>File mẫu</span>
            </button>

            {validItems.length > 0 && (
              <button
                type="button"
                onClick={() => exportProductsToExcel(validItems)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                title="Xuất bảng hiện tại ra file Excel (.xlsx)"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Xuất Excel</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleExpand}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                isExpanded
                  ? 'bg-blue-700 border-blue-700 text-white hover:bg-blue-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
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

        {/* Search & Spreadsheet Quick Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Lọc mã sản phẩm..."
              className="w-full h-8.5 pl-8.5 pr-7 text-xs bg-slate-50 border border-slate-200 rounded-lg placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Xóa lọc"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onAddBlankRows(10)}
            className="inline-flex items-center gap-1 h-8.5 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            title="Thêm 10 dòng trống vào cuối bảng"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+10 dòng</span>
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1 h-8.5 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            title="Nạp nhanh 5 mã sản phẩm mẫu"
          >
            <Table2 className="w-3.5 h-3.5 text-slate-500" />
            <span>Nạp mẫu</span>
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 h-8.5 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-red-600 hover:border-red-200 hover:bg-red-50/40 transition-colors whitespace-nowrap shrink-0"
            title="Xóa hết dữ liệu và mở sẵn 15 dòng trống"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Làm trống</span>
          </button>
        </div>

        {/* Inline Paste / Undo Status Bar */}
        {statusNote && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-blue-50/80 border border-blue-200/80 rounded-lg text-xs text-blue-900">
            <span>{statusNote}</span>
            <div className="flex items-center gap-2 shrink-0">
              {canUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-900 underline underline-offset-2"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Hoàn tác</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDismissStatus}
                className="text-blue-500 hover:text-blue-800"
                aria-label="Đóng thông báo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Built-in Excel-like 2-Column Spreadsheet Grid */}
      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-left border-collapse table-fixed">
          <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 select-none">
            <tr>
              <th className="w-11 py-2 text-center border-r border-slate-200 font-mono text-[11px] text-slate-400">
                #
              </th>
              <th className="py-2 px-3 border-r border-slate-200">
                <span className="font-mono text-[11px] text-slate-400 mr-1.5">A</span>
                <span>Mã sản phẩm</span>
              </th>
              <th className="w-28 sm:w-32 py-2 px-3 text-right border-r border-slate-200">
                <span className="font-mono text-[11px] text-slate-400 mr-1.5">B</span>
                <span>Số lượng</span>
              </th>
              <th className="w-20 py-2 px-2 text-right border-r border-slate-200">
                Tiến độ
              </th>
              <th className="w-9 py-2" aria-label="Xóa dòng" />
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 text-sm">
            {filteredRows.map(({ row, rowIndex }) => {
              const validIdx = rowIdToValidIndex.get(row.id);
              const hasCode = validIdx !== undefined;
              const isActive = hasCode && validIdx === activeValidIndex;
              const isDone = hasCode && validIdx < activeValidIndex;

              const parsedQty = Number.parseInt(row.quantity.trim(), 10);
              const safeQty = !Number.isNaN(parsedQty) && parsedQty > 0 ? parsedQty : 1;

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
                      ? 'bg-blue-50/75'
                      : hasCode
                        ? 'bg-white hover:bg-slate-50/70'
                        : 'bg-white hover:bg-slate-50/50'
                  }`}
                >
                  {/* Row Number (clickable to jump QR when row has code) */}
                  <td
                    onClick={() => {
                      if (hasCode) onSelectValidIndex(validIdx);
                    }}
                    className={`py-0 text-center border-r border-slate-200/80 font-mono text-xs tabular-nums select-none ${
                      hasCode ? 'cursor-pointer' : ''
                    } ${
                      isActive
                        ? 'bg-blue-100/70 text-blue-800 font-semibold'
                        : isDone
                          ? 'bg-slate-50/70 text-emerald-700'
                          : 'bg-slate-50/60 text-slate-400'
                    }`}
                    title={hasCode ? 'Nhấp để nhảy tới mã QR này' : undefined}
                  >
                    {rowIndex + 1}
                  </td>

                  {/* Column A: Product Code */}
                  <td className="p-0 border-r border-slate-200/80">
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
                      placeholder={rowIndex === 0 && validItems.length === 0 ? 'Gõ hoặc Ctrl+V từ Excel...' : ''}
                      aria-label={`Mã sản phẩm dòng ${rowIndex + 1}`}
                      className={`w-full h-9.5 px-3 bg-transparent font-mono text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 placeholder:font-sans placeholder:text-xs placeholder:text-slate-300 ${
                        isActive
                          ? 'text-blue-900 font-semibold'
                          : 'text-slate-900 font-medium'
                      }`}
                    />
                  </td>

                  {/* Column B: Quantity */}
                  <td className="p-0 border-r border-slate-200/80">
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
                      className={`w-full h-9.5 px-3 text-right bg-transparent font-mono text-sm tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 placeholder:text-slate-300 ${
                        isActive
                          ? 'text-blue-900 font-semibold'
                          : 'text-slate-800'
                      }`}
                    />
                  </td>

                  {/* Scan Progress */}
                  <td
                    onClick={() => {
                      if (hasCode) onSelectValidIndex(validIdx);
                    }}
                    className={`py-0 px-2 text-right border-r border-slate-200/80 font-mono text-xs tabular-nums whitespace-nowrap select-none ${
                      hasCode ? 'cursor-pointer' : ''
                    } ${
                      isActive
                        ? 'text-blue-700 font-semibold'
                        : isDone
                          ? 'text-emerald-700'
                          : 'text-slate-300'
                    }`}
                  >
                    {progressText}
                  </td>

                  {/* Delete / Clear Row */}
                  <td className="p-0 text-center">
                    <button
                      type="button"
                      onClick={() => onDeleteRow(rowIndex)}
                      className={`w-full h-9.5 inline-flex items-center justify-center transition-colors ${
                        hasCode || row.quantity !== ''
                          ? 'text-slate-300 hover:text-red-600 hover:bg-red-50'
                          : 'text-transparent group-hover:text-slate-300 hover:text-red-500'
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
                  className="py-10 text-center text-xs text-slate-500"
                >
                  Không tìm thấy mã sản phẩm khớp với "{searchQuery}".
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Helper Bar */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 rounded-b-xl">
        <span>
          Gõ trực tiếp hoặc nhấn <strong className="font-mono text-slate-700">Ctrl+V</strong> dán nhiều dòng từ Excel vào bất kỳ ô nào · Enter xuống dòng
        </span>
        {canUndo && !statusNote && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-700 font-medium whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Hoàn tác</span>
          </button>
        )}
      </div>
    </section>
  );
}
