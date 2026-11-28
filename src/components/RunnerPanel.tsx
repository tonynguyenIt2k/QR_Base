import {
  Download,
  Maximize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ErrorCorrectionLevel, ProductItem, QrFormatMode, RunnerConfig } from '../types';
import { downloadQrPng } from '../utils/qr';
import { QrCanvas } from './QrCanvas';

interface RunnerPanelProps {
  items: ProductItem[];
  activeItem: ProductItem | null;
  activeIndex: number;
  currentUnit: number;
  qrPayload: string;
  isPlaying: boolean;
  isBlankFlash: boolean;
  overallStepCurrent: number;
  overallStepTotal: number;
  config: RunnerConfig;
  onUpdateConfig: (patch: Partial<RunnerConfig>) => void;
  onTogglePlay: () => void;
  onStepNext: () => void;
  onStepPrev: () => void;
  onJumpProductNext: () => void;
  onJumpProductPrev: () => void;
  onRestart: () => void;
  onOpenFullscreen: () => void;
}

const SPEED_PRESETS = [500, 1000, 1500, 2000, 3000];
const ROW_STEP_PRESETS = [1, 2, 5, 10];
const QTY_STEP_PRESETS = [1, 2, 5, 10];
const FLASH_PRESETS = [
  { label: 'Tắt', value: 0 },
  { label: '150ms', value: 150 },
  { label: '300ms', value: 300 },
];

export function RunnerPanel({
  items,
  activeItem,
  activeIndex,
  currentUnit,
  qrPayload,
  isPlaying,
  isBlankFlash,
  overallStepCurrent,
  overallStepTotal,
  config,
  onUpdateConfig,
  onTogglePlay,
  onStepNext,
  onStepPrev,
  onJumpProductNext,
  onJumpProductPrev,
  onRestart,
  onOpenFullscreen,
}: RunnerPanelProps) {
  const hasItems = items.length > 0 && activeItem !== null;
  const itemQty = activeItem ? Math.max(1, activeItem.quantity) : 1;
  const displayUnit = Math.min(currentUnit, itemQty);
  const overallRatio =
    overallStepTotal > 0 ? Math.min(1, overallStepCurrent / overallStepTotal) : 0;

  const handleDownloadCurrent = () => {
    if (!activeItem) return;
    downloadQrPng(qrPayload, activeItem.code, config.errorCorrection);
  };

  return (
    <section className="bg-white rounded-xl border border-slate-200 flex flex-col lg:h-[calc(100vh-116px)] overflow-hidden">
      {/* Top Progress Hairline */}
      <div className="h-1 w-full bg-slate-100 overflow-hidden shrink-0">
        <div
          className="h-full bg-blue-700 origin-left transition-transform duration-150 ease-out"
          style={{ transform: `scaleX(${overallRatio})` }}
        />
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
        {/* 1. QR Focal Stage */}
        <div className="p-6 flex flex-col items-center">
          {/* Top Stage Meta Bar */}
          <div className="w-full flex items-center justify-between gap-4 mb-5">
            <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span className={isPlaying ? 'text-emerald-700 font-semibold' : 'text-slate-600 font-medium'}>
                {isPlaying ? 'Đang tự động chạy' : 'Đang tạm dừng'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Lượt {overallStepCurrent}/{overallStepTotal}
              </span>
              <span aria-hidden="true">·</span>
              <span>{(config.intervalMs / 1000).toFixed(1)}s/nhịp</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!hasItems}
                onClick={handleDownloadCurrent}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
                title="Tải ảnh PNG mã QR hiện tại"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải PNG</span>
              </button>
              <button
                type="button"
                disabled={!hasItems}
                onClick={onOpenFullscreen}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
                title="Mở chế độ quét toàn màn hình (Phím F)"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Toàn màn hình</span>
              </button>
            </div>
          </div>

          {/* QR Code Canvas */}
          {hasItems && activeItem ? (
            <>
              <QrCanvas
                value={qrPayload}
                size={config.qrSize}
                errorCorrectionLevel={config.errorCorrection}
                isBlankFlash={isBlankFlash}
              />

              {/* Active Product Readout */}
              <div className="mt-5 text-center w-full max-w-md">
                <div className="font-mono text-2xl font-bold tracking-tight text-slate-900 break-all">
                  {activeItem.code}
                </div>
                {activeItem.name && (
                  <p className="text-sm text-slate-600 mt-1 truncate">
                    {activeItem.name}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                  <span>
                    Dòng <strong className="font-mono text-slate-900">{activeIndex + 1}</strong> / {items.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Số lượng:{' '}
                    <strong className="font-mono text-blue-700">
                      {config.repeatByQuantity
                        ? `${displayUnit} / ${itemQty}`
                        : `${itemQty}`}
                    </strong>
                  </span>
                  {qrPayload !== activeItem.code && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600 truncate max-w-[200px]">
                        Chuỗi QR: {qrPayload}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="w-60 h-60 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-center px-6">
              <p className="text-sm font-medium text-slate-700">Chưa có mã QR</p>
              <p className="text-xs text-slate-500 mt-1">
                Nhập file Excel hoặc thêm sản phẩm bên trái để hiển thị mã QR.
              </p>
            </div>
          )}

          {/* Playback Control Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={!hasItems}
              onClick={onRestart}
              className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors"
              title="Chạy lại từ đầu (Phím R)"
              aria-label="Chạy lại từ đầu"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onJumpProductPrev}
              className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors"
              title={`Lùi ${config.rowStep} dòng sản phẩm`}
              aria-label="Sản phẩm trước"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onStepPrev}
              className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors"
              title="Bước trước (Phím ←)"
              aria-label="Bước trước"
            >
              <StepBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onTogglePlay}
              className={`h-10 px-6 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
                isPlaying
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
              title="Bắt đầu / Tạm dừng (Phím Space)"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Tạm dừng</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Chạy QR</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onStepNext}
              className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors"
              title="Bước kế tiếp (Phím →)"
              aria-label="Bước kế tiếp"
            >
              <StepForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onJumpProductNext}
              className="h-10 w-10 inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors"
              title={`Nhảy tới ${config.rowStep} dòng sản phẩm`}
              aria-label="Sản phẩm kế tiếp"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onUpdateConfig({ beepEnabled: !config.beepEnabled })}
              className={`h-10 w-10 inline-flex items-center justify-center rounded-lg border transition-colors ${
                config.beepEnabled
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700'
              }`}
              title={config.beepEnabled ? 'Tắt tiếng bíp chuyển mã' : 'Bật tiếng bíp chuyển mã'}
              aria-label="Bật tắt âm thanh bíp"
            >
              {config.beepEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onUpdateConfig({ loop: !config.loop })}
              className={`h-10 w-10 inline-flex items-center justify-center rounded-lg border transition-colors ${
                config.loop
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-700'
              }`}
              title={config.loop ? 'Đang bật lặp vô hạn danh sách' : 'Bật lặp lại khi hết danh sách'}
              aria-label="Lặp lại danh sách"
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. Step & Interval Configuration (Cài đặt độ chạy & bước nhảy) */}
        <div className="p-6 space-y-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold tracking-tight text-slate-900">
              Cài đặt độ chạy & bước nhảy
            </h2>
            <span className="text-xs text-slate-500">
              Phím tắt: Space chạy/dừng · ←/→ chuyển bước
            </span>
          </div>

          {/* Row 1: Speed / Interval */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="interval-seconds"
                className="text-xs font-medium text-slate-700"
              >
                Thời gian giữ mỗi mã (giây / nhịp)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="interval-seconds"
                  type="number"
                  step={0.1}
                  min={0.2}
                  max={30}
                  value={(config.intervalMs / 1000).toFixed(1)}
                  onChange={(e) => {
                    const sec = Number.parseFloat(e.target.value);
                    if (!Number.isNaN(sec)) {
                      const clampedMs = Math.round(Math.min(30000, Math.max(200, sec * 1000)));
                      onUpdateConfig({ intervalMs: clampedMs });
                    }
                  }}
                  className="w-20 h-8 px-2 text-right font-mono text-xs font-semibold tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <span className="text-xs text-slate-500 font-mono">giây</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="range"
                min={200}
                max={5000}
                step={100}
                value={Math.min(5000, config.intervalMs)}
                onChange={(e) =>
                  onUpdateConfig({ intervalMs: Number(e.target.value) })
                }
                aria-label="Thanh trượt tốc độ chuyển QR"
                className="precision-slider flex-1 min-w-[140px]"
              />
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {SPEED_PRESETS.map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onUpdateConfig({ intervalMs: ms })}
                    className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      config.intervalMs === ms
                        ? 'bg-white text-slate-900 font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {ms / 1000}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Row 2: Step Jumps (Bước nhảy dòng & Bước nhảy số lượng) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
            {/* Product Row Step */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="row-step-input"
                  className="text-xs font-medium text-slate-700"
                >
                  Bước nhảy dòng sản phẩm
                </label>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  +{config.rowStep} dòng
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="row-step-input"
                  type="number"
                  min={1}
                  max={500}
                  value={config.rowStep}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    onUpdateConfig({
                      rowStep: Number.isNaN(val) || val < 1 ? 1 : Math.min(500, val),
                    });
                  }}
                  className="w-16 h-8 px-2 text-right font-mono text-xs font-semibold tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  {ROW_STEP_PRESETS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => onUpdateConfig({ rowStep: step })}
                      className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        config.rowStep === step
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      +{step}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Số dòng nhảy qua khi chuyển sang mã sản phẩm kế tiếp.
              </p>
            </div>

            {/* Quantity Repeat & Step */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  Chạy theo cột Số lượng
                </span>
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ repeatByQuantity: true })}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      config.repeatByQuantity
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Lặp SL
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ repeatByQuantity: false })}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      !config.repeatByQuantity
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    1 lần/mã
                  </button>
                </div>
              </div>

              {config.repeatByQuantity ? (
                <>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={config.qtyStep}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        onUpdateConfig({
                          qtyStep: Number.isNaN(val) || val < 1 ? 1 : Math.min(1000, val),
                        });
                      }}
                      aria-label="Bước nhảy số lượng"
                      className="w-16 h-8 px-2 text-right font-mono text-xs font-semibold tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                      {QTY_STEP_PRESETS.map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => onUpdateConfig({ qtyStep: step })}
                          className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            config.qtyStep === step
                              ? 'bg-white text-slate-900 font-semibold shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          +{step}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Bước nhảy số lượng mỗi nhịp quét (VD: +2 sẽ đếm 2, 4, 6...).
                  </p>
                </>
              ) : (
                <p className="text-[11px] text-slate-500 pt-1">
                  Hiển thị mỗi mã sản phẩm đúng 1 lần, bỏ qua số lần lặp theo số lượng.
                </p>
              )}
            </div>
          </div>

          {/* Row 3: QR Content Format & Blank Flash */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Định dạng chuỗi mã QR
              </span>
              <div className="flex flex-wrap items-center gap-1 p-0.5 bg-slate-100 rounded-lg w-fit">
                {(
                  [
                    { id: 'code_only', label: 'Chỉ mã SP' },
                    { id: 'code_qty', label: 'Mã + SL' },
                    { id: 'code_seq', label: 'Mã + STT' },
                  ] as { id: QrFormatMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateConfig({ formatMode: mode.id })}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      config.formatMode === mode.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              {config.formatMode !== 'code_only' && (
                <div className="flex items-center gap-2 pt-0.5">
                  <label
                    htmlFor="qr-delimiter"
                    className="text-[11px] text-slate-500"
                  >
                    Ký tự phân cách:
                  </label>
                  <input
                    id="qr-delimiter"
                    type="text"
                    maxLength={4}
                    value={config.delimiter}
                    onChange={(e) =>
                      onUpdateConfig({ delimiter: e.target.value })
                    }
                    className="w-12 h-7 px-2 text-center font-mono text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Nháy trắng tách lượt (cho máy quét)
              </span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg w-fit">
                {FLASH_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => onUpdateConfig({ blankFlashMs: preset.value })}
                    className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      config.blankFlashMs === preset.value
                        ? 'bg-white text-slate-900 font-semibold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Ẩn nhanh QR giữa các lượt lặp để máy quét nhận biết lượt mới.
              </p>
            </div>
          </div>

          {/* Row 4: QR Size & Error Correction */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-slate-100">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">
                  Kích thước mã QR
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {config.qrSize}px
                </span>
              </div>
              <input
                type="range"
                min={180}
                max={340}
                step={10}
                value={config.qrSize}
                onChange={(e) =>
                  onUpdateConfig({ qrSize: Number(e.target.value) })
                }
                aria-label="Kích thước mã QR"
                className="precision-slider w-full"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                Mức sửa lỗi QR (ECC)
              </span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg w-fit">
                {(['L', 'M', 'Q', 'H'] as ErrorCorrectionLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdateConfig({ errorCorrection: lvl })}
                    className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      config.errorCorrection === lvl
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
