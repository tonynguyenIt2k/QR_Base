import {
  Pause,
  Play,
  RotateCcw,
  StepBack,
  StepForward,
  X,
} from 'lucide-react';
import type { ProductItem, RunnerConfig } from '../types';
import { QrCanvas } from './QrCanvas';

interface FullscreenRunnerProps {
  activeItem: ProductItem;
  activeIndex: number;
  totalItems: number;
  currentUnit: number;
  qrPayload: string;
  isPlaying: boolean;
  isBlankFlash: boolean;
  overallStepCurrent: number;
  overallStepTotal: number;
  config: RunnerConfig;
  onTogglePlay: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onRestart: () => void;
  onClose: () => void;
}

export function FullscreenRunner({
  activeItem,
  activeIndex,
  totalItems,
  currentUnit,
  qrPayload,
  isPlaying,
  isBlankFlash,
  overallStepCurrent,
  overallStepTotal,
  config,
  onTogglePlay,
  onStepPrev,
  onStepNext,
  onRestart,
  onClose,
}: FullscreenRunnerProps) {
  const itemQty = Math.max(1, activeItem.quantity);
  const displayUnit = Math.min(currentUnit, itemQty);
  const ratio =
    overallStepTotal > 0 ? Math.min(1, overallStepCurrent / overallStepTotal) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Chế độ quét QR toàn màn hình"
    >
      {/* Top Progress Line */}
      <div className="h-1 w-full bg-slate-800">
        <div
          className="h-full bg-blue-500 origin-left transition-transform duration-150"
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/80">
        <div className="flex items-center gap-3 text-sm text-slate-300 tabular-nums">
          <span className="font-semibold text-white">Chế độ quét toàn màn hình</span>
          <span aria-hidden="true">·</span>
          <span>
            Sản phẩm {activeIndex + 1}/{totalItems}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Lượt {overallStepCurrent}/{overallStepTotal}
          </span>
          <span aria-hidden="true">·</span>
          <span>{(config.intervalMs / 1000).toFixed(1)}s/nhịp</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          <span>Thoát (Esc)</span>
        </button>
      </div>

      {/* Main QR Stage */}
      <div className="flex-1 flex flex-col items-center justify-center p-6">
        <QrCanvas
          value={qrPayload}
          size={360}
          errorCorrectionLevel={config.errorCorrection}
          isBlankFlash={isBlankFlash}
          showFrameGuides={false}
        />

        <div className="mt-7 text-center">
          <div className="font-mono text-4xl font-bold tracking-wide text-white">
            {activeItem.code}
          </div>
          {activeItem.name && (
            <p className="text-base text-slate-300 mt-2">{activeItem.name}</p>
          )}
          <div className="mt-3 flex items-center justify-center gap-3 text-sm text-slate-400 font-mono tabular-nums">
            <span>
              Số lượng:{' '}
              <strong className="text-blue-400 text-lg">
                {config.repeatByQuantity
                  ? `${displayUnit} / ${itemQty}`
                  : `${itemQty}`}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>Bước nhảy dòng: +{config.rowStep}</span>
            {config.repeatByQuantity && (
              <>
                <span aria-hidden="true">·</span>
                <span>Bước nhảy SL: +{config.qtyStep}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="px-6 py-5 border-t border-slate-800/80 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onRestart}
          className="h-11 w-11 inline-flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
          aria-label="Chạy lại từ đầu"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onStepPrev}
          className="h-11 w-11 inline-flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
          aria-label="Bước trước"
        >
          <StepBack className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          className={`h-11 px-8 inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
            isPlaying
              ? 'bg-amber-600 hover:bg-amber-500'
              : 'bg-blue-600 hover:bg-blue-500'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="w-4 h-4" />
              <span>Tạm dừng (Space)</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              <span>Chạy QR (Space)</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onStepNext}
          className="h-11 w-11 inline-flex items-center justify-center rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
          aria-label="Bước kế tiếp"
        >
          <StepForward className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
