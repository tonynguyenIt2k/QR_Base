import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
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

export function PrintGridView({ items, config }: PrintGridViewProps) {
  const [expandByQuantity, setExpandByQuantity] = useState(false);
  const [labelQrSize, setLabelQrSize] = useState(140);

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
            payload: buildQrPayload(item, config.formatMode, config.delimiter, u),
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
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-slate-900">
            In lưới tem mã QR
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Đang hiển thị {entries.length} tem QR
            {expandByQuantity && totalRawExpanded > 300
              ? ` (giới hạn 300 tem đầu trên tổng ${totalRawExpanded})`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setExpandByQuantity(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                !expandByQuantity
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1 tem / sản phẩm
            </button>
            <button
              type="button"
              onClick={() => setExpandByQuantity(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                expandByQuantity
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Nhân bản theo SL
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 whitespace-nowrap">Cỡ QR:</span>
            <input
              type="range"
              min={100}
              max={200}
              step={10}
              value={labelQrSize}
              onChange={(e) => setLabelQrSize(Number(e.target.value))}
              className="precision-slider w-24"
            />
            <span className="text-xs font-mono tabular-nums text-slate-500 w-10">
              {labelQrSize}px
            </span>
          </div>

          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In trang tem</span>
          </button>
        </div>
      </div>

      {/* Grid */}
      {entries.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Chưa có mã sản phẩm nào để tạo lưới in QR. Hãy quay lại tab Trình chạy QR để nhập file Excel.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {entries.map((entry) => (
            <div
              key={entry.key}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col items-center text-center break-inside-avoid"
            >
              <QrCanvas
                value={entry.payload}
                size={labelQrSize}
                errorCorrectionLevel={config.errorCorrection}
                showFrameGuides={false}
              />
              <div className="mt-3 font-mono text-sm font-semibold text-slate-900 break-all">
                {entry.item.code}
              </div>
              {entry.item.name && (
                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                  {entry.item.name}
                </div>
              )}
              <div className="mt-1.5 flex items-center justify-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                <span>{entry.unitLabel}</span>
                <button
                  type="button"
                  onClick={() =>
                    downloadQrPng(entry.payload, entry.item.code, config.errorCorrection)
                  }
                  className="no-print text-slate-400 hover:text-blue-700 transition-colors"
                  title="Tải ảnh PNG"
                  aria-label={`Tải PNG ${entry.item.code}`}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
