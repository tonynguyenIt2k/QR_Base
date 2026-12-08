import { useMemo, useState } from 'react';
import { FileSpreadsheet, X, Check } from 'lucide-react';
import type { ColumnMapping, ParsedWorkbook, ProductItem } from '../types';
import {
  extractProductsFromSheet,
  getExcelColumnLabel,
  guessColumnMapping,
} from '../utils/excel';

interface ExcelMappingModalProps {
  workbook: ParsedWorkbook;
  onConfirm: (items: ProductItem[], mode: 'replace' | 'append') => void;
  onClose: () => void;
}

export function ExcelMappingModal({
  workbook,
  onConfirm,
  onClose,
}: ExcelMappingModalProps) {
  const [selectedSheetName, setSelectedSheetName] = useState(
    workbook.sheets[0]?.sheetName ?? ''
  );

  const activeSheet = useMemo(
    () =>
      workbook.sheets.find((s) => s.sheetName === selectedSheetName) ??
      workbook.sheets[0],
    [workbook.sheets, selectedSheetName]
  );

  const [mapping, setMapping] = useState<ColumnMapping>(() =>
    guessColumnMapping(activeSheet)
  );
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');

  const handleSheetChange = (sheetName: string) => {
    setSelectedSheetName(sheetName);
    const nextSheet = workbook.sheets.find((s) => s.sheetName === sheetName);
    if (nextSheet) {
      setMapping(guessColumnMapping(nextSheet));
    }
  };

  const columnOptions = useMemo(() => {
    const colCount = Math.max(
      ...activeSheet.rows.slice(0, 30).map((r) => r.length),
      1
    );
    const headerRow = activeSheet.rows[0] ?? [];
    return Array.from({ length: colCount }, (_, idx) => {
      const colLetter = getExcelColumnLabel(idx);
      const sampleText = headerRow[idx] ? ` — ${headerRow[idx]}` : '';
      return {
        index: idx,
        label: `Cột ${colLetter}${sampleText}`,
      };
    });
  }, [activeSheet]);

  const previewItems = useMemo(
    () => extractProductsFromSheet(activeSheet, mapping),
    [activeSheet, mapping]
  );

  const totalQty = useMemo(
    () => previewItems.reduce((sum, item) => sum + item.quantity, 0),
    [previewItems]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#131b2e]/55 dark:bg-black/70 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-mapping-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#111827] rounded-t-3xl sm:rounded-xl border-t sm:border border-[#c3c6d7] dark:border-[#2a364f] shadow-xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1 rounded-full bg-[#c3c6d7] dark:bg-[#334155]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-[#c3c6d7] dark:border-[#2a364f] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-[#004ac6] dark:text-[#60a5fa] shrink-0" />
            <div className="min-w-0">
              <h2
                id="excel-mapping-title"
                className="text-base font-semibold text-[#131b2e] dark:text-[#f1f5f9] truncate"
              >
                Cấu hình cột dữ liệu Excel
              </h2>
              <p className="text-xs text-[#434655] dark:text-[#b6c2d9] truncate">
                {workbook.fileName} · {previewItems.length} mã · Tổng{' '}
                <span className="font-mono tabular-nums">{totalQty}</span> SL
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 sm:w-8 sm:h-8 inline-flex items-center justify-center text-[#737686] dark:text-[#8494b2] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#172033] transition-colors shrink-0 cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto table-scroll">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {workbook.sheets.length > 1 && (
              <div>
                <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1.5">
                  Chọn trang tính (Sheet)
                </label>
                <select
                  value={selectedSheetName}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white dark:bg-[#172033] text-[#131b2e] dark:text-[#f1f5f9] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                >
                  {workbook.sheets.map((s) => (
                    <option key={s.sheetName} value={s.sheetName}>
                      {s.sheetName} ({s.rows.length} dòng)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1.5">
                Cột Mã sản phẩm (Bắt buộc)
              </label>
              <select
                value={mapping.codeCol}
                onChange={(e) =>
                  setMapping((prev) => ({
                    ...prev,
                    codeCol: Number(e.target.value),
                  }))
                }
                className="w-full h-10 px-3 text-sm bg-white dark:bg-[#172033] text-[#131b2e] dark:text-[#f1f5f9] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
              >
                {columnOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1.5">
                Cột Số lượng
              </label>
              <select
                value={mapping.qtyCol}
                onChange={(e) =>
                  setMapping((prev) => ({
                    ...prev,
                    qtyCol: Number(e.target.value),
                  }))
                }
                className="w-full h-10 px-3 text-sm bg-white dark:bg-[#172033] text-[#131b2e] dark:text-[#f1f5f9] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
              >
                <option value={-1}>Mặc định số lượng = 1</option>
                {columnOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1.5">
                Cột Tên sản phẩm / Ghi chú (Tùy chọn)
              </label>
              <select
                value={mapping.nameCol}
                onChange={(e) =>
                  setMapping((prev) => ({
                    ...prev,
                    nameCol: Number(e.target.value),
                  }))
                }
                className="w-full h-10 px-3 text-sm bg-white dark:bg-[#172033] text-[#131b2e] dark:text-[#f1f5f9] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
              >
                <option value={-1}>Không sử dụng</option>
                {columnOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#c3c6d7]/60 dark:border-[#2a364f]">
            <label className="inline-flex items-center gap-2 text-sm text-[#434655] dark:text-[#b6c2d9] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mapping.hasHeader}
                onChange={(e) =>
                  setMapping((prev) => ({
                    ...prev,
                    hasHeader: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-[#c3c6d7] dark:border-[#2a364f] text-[#2563eb] focus:ring-[#2563eb]"
              />
              <span>Dòng đầu tiên là tiêu đề cột</span>
            </label>

            <div className="inline-flex items-center gap-1 p-1 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  importMode === 'replace'
                    ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                    : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                }`}
              >
                Thay thế danh sách
              </button>
              <button
                type="button"
                onClick={() => setImportMode('append')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  importMode === 'append'
                    ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                    : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                }`}
              >
                Thêm vào cuối
              </button>
            </div>
          </div>

          {/* Preview table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-[#434655] dark:text-[#b6c2d9]">
                Xem trước dữ liệu (tối đa 6 dòng đầu)
              </span>
              <span className="text-xs text-[#737686] dark:text-[#8494b2] tabular-nums">
                Tìm thấy {previewItems.length} dòng hợp lệ
              </span>
            </div>
            <div className="border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg overflow-x-auto table-scroll">
              <table className="w-full min-w-[340px] text-sm text-left">
                <thead className="bg-[#f2f3ff] dark:bg-[#172033] border-b border-[#c3c6d7] dark:border-[#2a364f] text-xs font-medium text-[#434655] dark:text-[#b6c2d9]">
                  <tr>
                    <th className="py-2 px-3 w-10">#</th>
                    <th className="py-2 px-3">Mã sản phẩm</th>
                    {mapping.nameCol >= 0 && (
                      <th className="py-2 px-3">Tên / Ghi chú</th>
                    )}
                    <th className="py-2 px-3 text-right w-24">Số lượng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c3c6d7]/60 dark:divide-[#1f2a40]">
                  {previewItems.slice(0, 6).map((item, idx) => (
                    <tr key={item.id} className="bg-white dark:bg-[#111827]">
                      <td className="py-2 px-3 text-xs text-[#737686] dark:text-[#8494b2] font-mono tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono text-[#131b2e] dark:text-[#f1f5f9] font-medium">
                        {item.code}
                      </td>
                      {mapping.nameCol >= 0 && (
                        <td className="py-2 px-3 text-[#434655] dark:text-[#b6c2d9] truncate max-w-[200px]">
                          {item.name || '—'}
                        </td>
                      )}
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#131b2e] dark:text-[#f1f5f9] font-medium">
                        {item.quantity}
                      </td>
                    </tr>
                  ))}
                  {previewItems.length === 0 && (
                    <tr>
                      <td
                        colSpan={mapping.nameCol >= 0 ? 4 : 3}
                        className="py-6 text-center text-sm text-[#737686] dark:text-[#8494b2]"
                      >
                        Không tìm thấy dòng hợp lệ với cấu hình cột hiện tại.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 sm:gap-3 px-4 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:py-4 border-t border-[#c3c6d7] dark:border-[#2a364f] bg-[#f2f3ff]/60 dark:bg-[#172033]/75 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-11 sm:h-9 px-4 text-sm font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl sm:rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={previewItems.length === 0}
            onClick={() => onConfirm(previewItems, importMode)}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 h-11 sm:h-9 px-4 text-sm font-medium text-white bg-[#2563eb] rounded-xl sm:rounded-lg hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Nhập {previewItems.length} mã SP</span>
          </button>
        </div>
      </div>
    </div>
  );
}
