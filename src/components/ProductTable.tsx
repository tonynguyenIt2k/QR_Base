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
      className={`relative bg-white rounded-xl border transition-colors flex flex-col min-h-[580px] lg:h-[calc(100vh-100px)] shadow-[0_1px_2px_rgba(19,27,46,0.04)] overflow-hidden ${
        isDragging ? 'border-[#004ac6] bg-[#dbe1ff]/20' : 'border-[#c3c6d7]'
      }`}
    >
      {/* Drag-and-drop Excel overlay */}
      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#f2f3ff]/95 rounded-xl border-2 border-dashed border-[#004ac6]">
          <Upload className="w-8 h-8 text-[#004ac6] mb-2" />
          <p className="text-sm font-semibold text-[#00174b]">
            Thả file Excel (.xlsx, .xls, .csv) vào bảng để nạp dữ liệu
          </p>
        </div>
      )}

      {/* Card Header */}
      <div className="px-5 py-4 border-b border-[#c3c6d7] flex flex-wrap items-center justify-between gap-3 bg-white">
        <div>
          <h1 className="font-display text-[17px] font-bold tracking-tight text-[#131b2e]">
            Bảng mã sản phẩm & số lượng
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#434655] mt-0.5 tabular-nums">
            <span>
              <strong className="font-mono text-[#131b2e]">{validItems.length}</strong> mã hợp lệ
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
            <span>
              Tổng <strong className="font-mono text-[#131b2e]">{totalQuantity}</strong> SL
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
            <span>{gridRows.length} dòng sẵn</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onTriggerFilePicker && (
            <button
              type="button"
              onClick={onTriggerFilePicker}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              title="Nhập dữ liệu từ file Excel (.xlsx, .xls, .csv)"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Nhập Excel</span>
            </button>
          )}

          <button
            type="button"
            onClick={downloadSampleExcel}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#434655] hover:text-[#131b2e] hover:bg-[#f2f3ff] border border-transparent hover:border-[#c3c6d7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Tải file Excel mẫu (.xlsx)"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>File mẫu</span>
          </button>

          {validItems.length > 0 && (
            <button
              type="button"
              onClick={() => exportProductsToExcel(validItems)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#434655] hover:text-[#131b2e] hover:bg-[#f2f3ff] border border-transparent hover:border-[#c3c6d7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Xuất bảng hiện tại ra file Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Excel</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleExpand}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isExpanded
                ? 'bg-[#004ac6] border-[#004ac6] text-white hover:bg-[#003ea8]'
                : 'bg-white border-[#c3c6d7] text-[#131b2e] hover:bg-[#f2f3ff]'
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
      <div className="px-5 py-2.5 bg-[#f2f3ff]/70 border-b border-[#c3c6d7]/80 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[170px]">
            <Search className="w-3.5 h-3.5 text-[#737686] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm mã sản phẩm..."
              className="w-full h-8.5 pl-8.5 pr-7 text-xs bg-white border border-[#c3c6d7] rounded-lg text-[#131b2e] placeholder:text-[#737686] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#737686] hover:text-[#131b2e] cursor-pointer"
                aria-label="Xóa lọc"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onAddBlankRows(10)}
            className="inline-flex items-center gap-1 h-8.5 px-2.5 text-xs font-medium text-[#131b2e] bg-white border border-[#c3c6d7] rounded-lg hover:bg-[#eaedff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Thêm 10 dòng trống vào cuối bảng"
          >
            <Plus className="w-3.5 h-3.5 text-[#004ac6]" />
            <span>+10 dòng</span>
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1 h-8.5 px-2.5 text-xs font-medium text-[#131b2e] bg-white border border-[#c3c6d7] rounded-lg hover:bg-[#eaedff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Nạp nhanh 5 mã sản phẩm mẫu"
          >
            <Table2 className="w-3.5 h-3.5 text-[#434655]" />
            <span>Nạp mẫu</span>
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 h-8.5 px-2.5 text-xs font-medium text-[#434655] bg-white border border-[#c3c6d7] rounded-lg hover:text-[#ba1a1a] hover:border-[#ba1a1a]/40 hover:bg-[#ffdad6]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Xóa hết dữ liệu và mở sẵn 15 dòng trống"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Làm trống</span>
          </button>
        </div>

        {/* Inline Paste / Undo Status Bar */}
        {statusNote && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#dbe1ff]/65 border border-[#004ac6]/25 rounded-lg text-xs text-[#00174b]">
            <span>{statusNote}</span>
            <div className="flex items-center gap-2.5 shrink-0">
              {canUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="inline-flex items-center gap-1 font-semibold text-[#004ac6] hover:text-[#00174b] underline underline-offset-2 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Hoàn tác</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDismissStatus}
                className="text-[#003ea8] hover:text-[#00174b] cursor-pointer"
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
          <thead className="sticky top-0 z-10 bg-[#f2f3ff] border-b border-[#c3c6d7] text-[11px] font-semibold uppercase tracking-wider text-[#434655] select-none">
            <tr>
              <th className="w-11 py-2.5 text-center border-r border-[#c3c6d7]/70 font-mono text-[#737686]">
                #
              </th>
              <th className="py-2.5 px-3 border-r border-[#c3c6d7]/70">
                <span className="font-mono text-[#737686] mr-1.5">A</span>
                <span>Mã sản phẩm</span>
              </th>
              <th className="w-28 sm:w-32 py-2.5 px-3 text-right border-r border-[#c3c6d7]/70">
                <span className="font-mono text-[#737686] mr-1.5">B</span>
                <span>Số lượng</span>
              </th>
              <th className="w-24 py-2.5 px-3 text-right border-r border-[#c3c6d7]/70">
                Tiến độ
              </th>
              <th className="w-10 py-2.5" aria-label="Xóa dòng" />
            </tr>
          </thead>

          <tbody className="divide-y divide-[#c3c6d7]/55 text-sm">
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
                      ? 'bg-[#dbe1ff]/45'
                      : 'bg-white hover:bg-[#f2f3ff]/60'
                  }`}
                >
                  {/* Row Number */}
                  <td
                    onClick={() => {
                      if (hasCode) onSelectValidIndex(validIdx);
                    }}
                    className={`py-0 text-center border-r border-[#c3c6d7]/60 font-mono text-xs tabular-nums select-none ${
                      hasCode ? 'cursor-pointer' : ''
                    } ${
                      isActive
                        ? 'bg-[#dbe1ff] text-[#003ea8] font-bold shadow-[inset_3px_0_0_#004ac6]'
                        : isDone
                          ? 'bg-[#f2f3ff]/50 text-[#006c49] font-medium'
                          : 'bg-[#faf8ff] text-[#737686]'
                    }`}
                    title={hasCode ? 'Nhấp để nhảy tới mã QR này' : undefined}
                  >
                    {rowIndex + 1}
                  </td>

                  {/* Column A: Product Code */}
                  <td className="p-0 border-r border-[#c3c6d7]/60">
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
                          ? 'Gõ hoặc Ctrl+V từ Excel...'
                          : ''
                      }
                      aria-label={`Mã sản phẩm dòng ${rowIndex + 1}`}
                      className={`w-full h-10 px-3 bg-transparent font-mono text-[13px] focus:bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563eb] placeholder:font-sans placeholder:text-xs placeholder:text-[#737686]/60 ${
                        isActive
                          ? 'text-[#003ea8] font-semibold'
                          : 'text-[#131b2e] font-medium'
                      }`}
                    />
                  </td>

                  {/* Column B: Quantity */}
                  <td className="p-0 border-r border-[#c3c6d7]/60">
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
                      className={`w-full h-10 px-3 text-right bg-transparent font-mono text-[13px] tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563eb] placeholder:text-[#737686]/50 ${
                        isActive
                          ? 'text-[#003ea8] font-semibold'
                          : 'text-[#131b2e]'
                      }`}
                    />
                  </td>

                  {/* Scan Progress */}
                  <td
                    onClick={() => {
                      if (hasCode) onSelectValidIndex(validIdx);
                    }}
                    className={`py-0 px-3 text-right border-r border-[#c3c6d7]/60 font-mono text-xs tabular-nums whitespace-nowrap select-none ${
                      hasCode ? 'cursor-pointer' : ''
                    } ${
                      isActive
                        ? 'text-[#004ac6] font-bold'
                        : isDone
                          ? 'text-[#006c49] font-medium'
                          : 'text-[#737686]/60'
                    }`}
                  >
                    {progressText}
                  </td>

                  {/* Delete / Clear Row */}
                  <td className="p-0 text-center">
                    <button
                      type="button"
                      onClick={() => onDeleteRow(rowIndex)}
                      className={`w-full h-10 inline-flex items-center justify-center transition-colors cursor-pointer ${
                        hasCode || row.quantity !== ''
                          ? 'text-[#737686]/60 hover:text-[#ba1a1a] hover:bg-[#ffdad6]/40'
                          : 'text-transparent group-hover:text-[#737686]/50 hover:text-[#ba1a1a]'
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
                  className="py-12 text-center text-xs text-[#434655]"
                >
                  Không tìm thấy mã sản phẩm khớp với "{searchQuery}".
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Bottom Helper Bar */}
      <div className="px-5 py-2.5 border-t border-[#c3c6d7] bg-[#f2f3ff]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#434655]">
        <span>
          Gõ trực tiếp hoặc nhấn <strong className="font-mono text-[#131b2e]">Ctrl+V</strong> dán nhiều dòng từ Excel vào bất kỳ ô nào · Enter xuống dòng
        </span>
        {canUndo && !statusNote && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1 text-[#004ac6] hover:text-[#00174b] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Hoàn tác</span>
          </button>
        )}
      </div>
    </section>
  );
}
