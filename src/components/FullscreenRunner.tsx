import { useEffect, useState } from 'react';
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

function computeResponsiveQrSize(): number {
  if (typeof window === 'undefined') return 320;
  const maxByWidth = window.innerWidth - 64;
  const maxByHeight = window.innerHeight - 310;
  return Math.max(180, Math.min(360, Math.floor(Math.min(maxByWidth, maxByHeight))));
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
  const [qrSize, setQrSize] = useState<number>(computeResponsiveQrSize);

  useEffect(() => {
    const handleResize = () => setQrSize(computeResponsiveQrSize());
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const itemQty = Math.max(1, activeItem.quantity);
  const displayUnit = Math.min(currentUnit, itemQty);
  const ratio =
    overallStepTotal > 0 ? Math.min(1, overallStepCurrent / overallStepTotal) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col pt-safe"
      role="dialog"
      aria-modal="true"
      aria-label="Chế độ quét QR toàn màn hình"
    >
      {/* Top Progress Line */}
      <div className="h-1 w-full bg-slate-800 shrink-0">
        <div
          className="h-full bg-blue-500 origin-left transition-transform duration-150"
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 sm:px-6 py-3 sm:py-4 border-b border-slate-800/80 shrink-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs sm:text-sm text-slate-300 tabular-nums min-w-0">
          <span className="hidden sm:inline font-semibold text-white">
            Chế độ quét toàn màn hình
          </span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span className="font-semibold text-white sm:font-normal sm:text-slate-300">
            SP {activeIndex + 1}/{totalItems}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Lượt {overallStepCurrent}/{overallStepTotal}
          </span>
          <span aria-hidden="true">·</span>
          <span>{(config.intervalMs / 1000).toFixed(1)}s</span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 h-10 sm:h-8 px-3 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Thoát</span>
          <span className="hidden sm:inline">(Esc)</span>
        </button>
      </div>

      {/* Main QR Stage */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-4 sm:p-6 overflow-y-auto">
        <QrCanvas
          value={qrPayload}
          size={qrSize}
          errorCorrectionLevel={config.errorCorrection}
          isBlankFlash={isBlankFlash}
          showFrameGuides={false}
        />

        <div className="mt-5 sm:mt-7 text-center max-w-full px-2">
          <div className="font-mono text-2xl sm:text-4xl font-bold tracking-wide text-white break-all">
            {activeItem.code}
          </div>
          {activeItem.name && (
            <p className="text-sm sm:text-base text-slate-300 mt-1.5 sm:mt-2 line-clamp-2">
              {activeItem.name}
            </p>
          )}
          <div className="mt-2.5 sm:mt-3 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-400 font-mono tabular-nums">
            <span>
              SL:{' '}
              <strong className="text-blue-400 text-base sm:text-lg">
                {config.repeatByQuantity
                  ? `${displayUnit} / ${itemQty}`
                  : `${itemQty}`}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>Dòng +{config.rowStep}</span>
            {config.repeatByQuantity && (
              <>
                <span aria-hidden="true">·</span>
                <span>SL +{config.qtyStep}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Controls (Thumb-Zone + Safe Area) */}
      <div className="px-3.5 sm:px-6 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:py-5 border-t border-slate-800/80 flex items-center justify-center gap-2.5 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onRestart}
          className="h-12 w-12 sm:h-11 sm:w-11 inline-flex items-center justify-center rounded-xl sm:rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
          aria-label="Chạy lại từ đầu"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onStepPrev}
          className="h-12 w-12 sm:h-11 sm:w-11 inline-flex items-center justify-center rounded-xl sm:rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
          aria-label="Bước trước"
        >
          <StepBack className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          className={`flex-1 sm:flex-initial h-12 sm:h-11 px-5 sm:px-8 inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-lg text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isPlaying
              ? 'bg-amber-600 hover:bg-amber-500'
              : 'bg-blue-600 hover:bg-blue-500'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
              <span className="hidden sm:inline">(Space)</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              <span>Chạy QR</span>
              <span className="hidden sm:inline">(Space)</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onStepNext}
          className="h-12 w-12 sm:h-11 sm:w-11 inline-flex items-center justify-center rounded-xl sm:rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
          aria-label="Bước kế tiếp"
        >
          <StepForward className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
