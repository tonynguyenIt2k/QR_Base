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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-mapping-title"
    >
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-blue-700 shrink-0" />
            <div className="min-w-0">
              <h2
                id="excel-mapping-title"
                className="text-base font-semibold text-slate-900 truncate"
              >
                Cấu hình cột dữ liệu Excel
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {workbook.fileName} · {previewItems.length} mã sản phẩm · Tổng{' '}
                <span className="font-mono tabular-nums">{totalQty}</span> SL
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {workbook.sheets.length > 1 && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Chọn trang tính (Sheet)
                </label>
                <select
                  value={selectedSheetName}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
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
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {columnOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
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
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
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
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mapping.hasHeader}
                onChange={(e) =>
                  setMapping((prev) => ({
                    ...prev,
                    hasHeader: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Dòng đầu tiên là tiêu đề cột</span>
            </label>

            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  importMode === 'replace'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Thay thế danh sách
              </button>
              <button
                type="button"
                onClick={() => setImportMode('append')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  importMode === 'append'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Thêm vào cuối
              </button>
            </div>
          </div>

          {/* Preview table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-600">
                Xem trước dữ liệu (tối đa 6 dòng đầu)
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                Tìm thấy {previewItems.length} dòng hợp lệ
              </span>
            </div>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="py-2 px-3 w-10">#</th>
                    <th className="py-2 px-3">Mã sản phẩm</th>
                    {mapping.nameCol >= 0 && (
                      <th className="py-2 px-3">Tên / Ghi chú</th>
                    )}
                    <th className="py-2 px-3 text-right w-24">Số lượng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewItems.slice(0, 6).map((item, idx) => (
                    <tr key={item.id} className="bg-white">
                      <td className="py-2 px-3 text-xs text-slate-400 font-mono tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-900 font-medium">
                        {item.code}
                      </td>
                      {mapping.nameCol >= 0 && (
                        <td className="py-2 px-3 text-slate-600 truncate max-w-[200px]">
                          {item.name || '—'}
                        </td>
                      )}
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                        {item.quantity}
                      </td>
                    </tr>
                  ))}
                  {previewItems.length === 0 && (
                    <tr>
                      <td
                        colSpan={mapping.nameCol >= 0 ? 4 : 3}
                        className="py-6 text-center text-sm text-slate-500"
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
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={previewItems.length === 0}
            onClick={() => onConfirm(previewItems, importMode)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>Nhập {previewItems.length} mã sản phẩm</span>
          </button>
        </div>
      </div>
    </div>
  );
}
