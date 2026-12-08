import { useMemo, useState } from 'react';
import {
  Download,
  Minus,
  Plus,
  Printer,
  SlidersHorizontal,
} from 'lucide-react';
import type { ProductItem, RunnerConfig } from '../types';
import { buildQrPayload, downloadQrPng } from '../utils/qr';
import { QrCanvas } from './QrCanvas';

interface PrintGridViewProps {
  items: ProductItem[];
  config: RunnerConfig;
}

interface LabelEntry {
  key: string;
  item: ProductItem;
  payload: string;
  unitLabel: string;
}

type PaperSize = 'A4' | 'A5';
type ColumnCount = 3 | 4 | 5;

const COLUMN_CLASSES: Record<ColumnCount, string> = {
  3: 'grid-cols-2 sm:grid-cols-3 print:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4 print:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-5 print:grid-cols-5',
};

export function PrintGridView({ items, config }: PrintGridViewProps) {
  const [expandByQuantity, setExpandByQuantity] = useState(false);
  const [paperSize, setPaperSize] = useState<PaperSize>('A4');
  const [columns, setColumns] = useState<ColumnCount>(4);
  const [labelQrSize, setLabelQrSize] = useState(128);
  const [showSku, setShowSku] = useState(true);
  const [showName, setShowName] = useState(true);
  const [showQuantity, setShowQuantity] = useState(true);
  const [zoomPercent, setZoomPercent] = useState(100);

  const entries = useMemo<LabelEntry[]>(() => {
    const result: LabelEntry[] = [];
    const maxLabels = 300;

    for (const item of items) {
      if (!expandByQuantity) {
        result.push({
          key: item.id,
          item,
          payload: buildQrPayload(item, config.formatMode, config.delimiter, 1),
          unitLabel: `SL: ${item.quantity}`,
        });
      } else {
        const qty = Math.max(1, item.quantity);
        for (let u = 1; u <= qty; u++) {
          if (result.length >= maxLabels) break;
          result.push({
            key: `${item.id}-${u}`,
            item,
            payload: buildQrPayload(
              item,
              config.formatMode,
              config.delimiter,
              u
            ),
            unitLabel: `${u}/${qty}`,
          });
        }
      }
      if (result.length >= maxLabels) break;
    }

    return result;
  }, [items, expandByQuantity, config.formatMode, config.delimiter]);

  const totalRawExpanded = useMemo(
    () => items.reduce((sum, i) => sum + Math.max(1, i.quantity), 0),
    [items]
  );

  return (
    <div className="flex flex-col lg:flex-row items-start gap-5">
      {/* Left Configuration Sidebar (Stitch 300px Print Studio Panel) */}
      <aside className="no-print w-full lg:w-[300px] shrink-0 bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] lg:sticky lg:top-[76px] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#c3c6d7] dark:border-[#2a364f] flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#004ac6] dark:text-[#60a5fa] shrink-0" />
          <div>
            <h1 className="font-display text-[15px] font-bold text-[#131b2e] dark:text-[#f1f5f9]">
              Cấu hình trang in
            </h1>
            <p className="text-[11px] text-[#434655] dark:text-[#b6c2d9] tabular-nums">
              {entries.length} tem QR sẵn sàng
              {expandByQuantity && totalRawExpanded > 300
                ? ` (giới hạn 300/${totalRawExpanded})`
                : ''}
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 sm:space-y-5">
          {/* Generation Mode */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
              Chế độ xuất tem
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
              <button
                type="button"
                onClick={() => setExpandByQuantity(false)}
                className={`min-h-[38px] sm:min-h-0 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  !expandByQuantity
                    ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                    : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                }`}
              >
                1 tem / SP
              </button>
              <button
                type="button"
                onClick={() => setExpandByQuantity(true)}
                className={`min-h-[38px] sm:min-h-0 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  expandByQuantity
                    ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                    : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                }`}
              >
                Nhân bản SL
              </button>
            </div>
          </div>

          {/* Paper Size */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
              Khổ giấy
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'A4', sub: '210 × 297 mm' },
                  { id: 'A5', sub: '148 × 210 mm' },
                ] as { id: PaperSize; sub: string }[]
              ).map((paper) => {
                const active = paperSize === paper.id;
                return (
                  <button
                    key={paper.id}
                    type="button"
                    onClick={() => setPaperSize(paper.id)}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#dbe1ff]/50 dark:bg-[#1e3258] border-[#004ac6] dark:border-[#60a5fa] text-[#003ea8] dark:text-[#93c5fd]'
                        : 'bg-white dark:bg-[#172033] border-[#c3c6d7] dark:border-[#2a364f] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40]'
                    }`}
                  >
                    <div className="font-mono text-xs font-bold">
                      {paper.id}
                    </div>
                    <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9] font-mono tabular-nums mt-0.5">
                      {paper.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Columns Selector */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
              Số cột mỗi hàng
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
              {([3, 4, 5] as ColumnCount[]).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setColumns(col)}
                  className={`min-h-[38px] sm:min-h-0 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                    columns === col
                      ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-bold shadow-xs'
                      : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                  }`}
                >
                  {col} cột
                </button>
              ))}
            </div>
          </div>

          {/* QR Size Slider + Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="print-qr-size"
                className="text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9]"
              >
                Kích thước mã QR
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="print-qr-size"
                  type="number"
                  min={80}
                  max={200}
                  step={4}
                  value={labelQrSize}
                  onChange={(e) => {
                    const v = Number.parseInt(e.target.value, 10);
                    if (!Number.isNaN(v)) {
                      setLabelQrSize(Math.min(200, Math.max(80, v)));
                    }
                  }}
                  className="w-16 h-7 px-2 text-right font-mono text-xs font-semibold tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-md text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                />
                <span className="text-[11px] font-mono text-[#737686] dark:text-[#8494b2]">px</span>
              </div>
            </div>
            <input
              type="range"
              min={80}
              max={200}
              step={4}
              value={labelQrSize}
              onChange={(e) => setLabelQrSize(Number(e.target.value))}
              aria-label="Kích thước mã QR in lưới"
              className="precision-slider w-full"
            />
          </div>

          {/* Label Metadata Toggles */}
          <div className="space-y-2.5 pt-3 border-t border-[#c3c6d7]/70 dark:border-[#2a364f]">
            <span className="block text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
              Hiển thị trên mỗi tem
            </span>

            {[
              { label: 'Mã sản phẩm (SKU)', checked: showSku, toggle: () => setShowSku((v) => !v) },
              { label: 'Tên sản phẩm', checked: showName, toggle: () => setShowName((v) => !v) },
              { label: 'Số lượng / Thứ tự', checked: showQuantity, toggle: () => setShowQuantity((v) => !v) },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3"
              >
                <span className="text-xs text-[#434655] dark:text-[#b6c2d9]">{row.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={row.checked}
                  onClick={row.toggle}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    row.checked ? 'bg-[#2563eb]' : 'bg-[#c3c6d7] dark:bg-[#2a364f]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform ${
                      row.checked ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>

          {/* Primary Print Action */}
          <div className="pt-2 space-y-2">
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={() => window.print()}
              className="w-full h-11 sm:h-10 inline-flex items-center justify-center gap-2 text-sm sm:text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] disabled:opacity-40 rounded-xl sm:rounded-lg transition-colors shadow-xs cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>In ngay ({entries.length} tem)</span>
            </button>
            <p className="text-[11px] text-[#737686] dark:text-[#8494b2] leading-relaxed">
              Mẹo: Trong hộp thoại in của trình duyệt, chọn đúng khổ giấy{' '}
              <strong className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">{paperSize}</strong>{' '}
              và tắt mục Đầu trang/Chân trang để tem căn đều mép.
            </p>
          </div>
        </div>
      </aside>

      {/* Right Live Paper Sheet Preview */}
      <div className="flex-1 min-w-0 w-full space-y-4">
        {/* Preview Controls Bar */}
        <div
          id="zoom-controls"
          className="no-print bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(19,27,46,0.04)]"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#434655] dark:text-[#b6c2d9] tabular-nums">
            <span className="font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
              Xem trước bản in
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#2a364f]">·</span>
            <span className="font-mono">Khổ {paperSize}</span>
            <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#2a364f]">·</span>
            <span className="font-mono">{columns} cột</span>
            <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#2a364f]">·</span>
            <span className="font-mono">{entries.length} tem</span>
          </div>

          <div className="flex items-center gap-1 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.max(70, z - 10))}
              disabled={zoomPercent <= 70}
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[#434655] dark:text-[#b6c2d9] hover:bg-white dark:hover:bg-[#1f2a40] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] disabled:opacity-40 transition-colors cursor-pointer"
              aria-label="Thu nhỏ bản xem trước"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomPercent(100)}
              className="px-2 h-7 text-xs font-mono font-semibold tabular-nums text-[#131b2e] dark:text-[#f1f5f9] hover:bg-white dark:hover:bg-[#1f2a40] rounded-md transition-colors cursor-pointer"
              title="Đặt lại mức phóng 100%"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              onClick={() => setZoomPercent((z) => Math.min(120, z + 10))}
              disabled={zoomPercent >= 120}
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[#434655] dark:text-[#b6c2d9] hover:bg-white dark:hover:bg-[#1f2a40] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] disabled:opacity-40 transition-colors cursor-pointer"
              aria-label="Phóng to bản xem trước"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Paper Sheet Backdrop */}
        {entries.length === 0 ? (
          <div className="bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] p-14 text-center">
            <p className="font-display text-base font-bold text-[#131b2e] dark:text-[#f1f5f9]">
              Chưa có mã sản phẩm để in lưới
            </p>
            <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-1.5">
              Hãy quay lại tab Trình chạy QR để nhập file Excel hoặc dán danh sách mã sản phẩm.
            </p>
          </div>
        ) : (
          <div className="bg-[#eaedff]/55 dark:bg-[#0f172a] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl p-2.5 sm:p-8 overflow-x-auto flex justify-center print:bg-white print:border-0 print:p-0">
            <div
              id="paper-sheet"
              style={{
                transform: zoomPercent === 100 ? undefined : `scale(${zoomPercent / 100})`,
              }}
              className={`w-full bg-white border border-[#c3c6d7] dark:border-[#334155] shadow-[0_14px_34px_-10px_rgba(19,27,46,0.14)] dark:shadow-[0_18px_40px_-10px_rgba(0,0,0,0.6)] rounded-sm p-3 sm:p-7 origin-top transition-transform ${
                paperSize === 'A4' ? 'max-w-[820px]' : 'max-w-[580px]'
              }`}
            >
              <div className={`grid gap-2.5 sm:gap-3.5 ${COLUMN_CLASSES[columns]}`}>
                {entries.map((entry) => (
                  <div
                    key={entry.key}
                    className="group relative bg-white rounded-lg border border-dashed border-[#c3c6d7] p-2.5 sm:p-3 flex flex-col items-center text-center break-inside-avoid"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        downloadQrPng(
                          entry.payload,
                          entry.item.code,
                          config.errorCorrection
                        )
                      }
                      className="no-print absolute top-1.5 right-1.5 p-1.5 sm:p-1 rounded-md text-[#737686] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:text-[#004ac6] hover:bg-[#f2f3ff] transition-all cursor-pointer"
                      title="Tải ảnh PNG"
                      aria-label={`Tải PNG ${entry.item.code}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <QrCanvas
                      value={entry.payload}
                      size={labelQrSize}
                      errorCorrectionLevel={config.errorCorrection}
                      showFrameGuides={false}
                    />

                    {showSku && (
                      <div className="mt-2.5 font-mono text-xs font-bold text-[#131b2e] break-all leading-tight">
                        {entry.item.code}
                      </div>
                    )}

                    {showName && entry.item.name && (
                      <div className="text-[11px] text-[#434655] mt-0.5 line-clamp-1">
                        {entry.item.name}
                      </div>
                    )}

                    {showQuantity && (
                      <div className="mt-1 text-[11px] font-mono tabular-nums text-[#737686]">
                        {entry.unitLabel}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
