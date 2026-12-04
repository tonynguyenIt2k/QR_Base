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
import type {
  ErrorCorrectionLevel,
  ProductItem,
  QrFormatMode,
  RunnerConfig,
} from '../types';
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
    <section className="bg-white rounded-xl border border-[#c3c6d7] shadow-[0_1px_2px_rgba(19,27,46,0.04)] flex flex-col lg:h-[calc(100vh-100px)] lg:sticky lg:top-[76px] overflow-hidden">
      {/* Top Progress Hairline */}
      <div className="h-1 w-full bg-[#eaedff] overflow-hidden shrink-0">
        <div
          className="h-full bg-[#2563eb] origin-left transition-transform duration-150 ease-out"
          style={{ transform: `scaleX(${overallRatio})` }}
        />
      </div>

      {/* Card Header */}
      <div className="px-5 py-3.5 border-b border-[#c3c6d7]/80 flex items-center justify-between gap-3 bg-white shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-[15px] font-bold text-[#131b2e]">
            Trình phát mã QR
          </h2>
          <div className="flex items-center gap-2 text-xs text-[#434655] mt-0.5 tabular-nums">
            <span
              className={
                isPlaying
                  ? 'text-[#006c49] font-semibold'
                  : 'text-[#434655] font-medium'
              }
            >
              {isPlaying ? 'Đang tự động chạy' : 'Đang tạm dừng'}
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
            <span className="font-mono">
              {overallStepCurrent}/{overallStepTotal}
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
            <span className="font-mono">{(config.intervalMs / 1000).toFixed(1)}s</span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={!hasItems}
            onClick={handleDownloadCurrent}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#434655] hover:text-[#131b2e] hover:bg-[#f2f3ff] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Tải ảnh PNG mã QR hiện tại"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            disabled={!hasItems}
            onClick={onOpenFullscreen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#131b2e] bg-[#f2f3ff] hover:bg-[#eaedff] border border-[#c3c6d7] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Mở chế độ quét toàn màn hình (Phím F)"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#004ac6]" />
            <span>Toàn màn hình</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto table-scroll divide-y divide-[#c3c6d7]/80">
        {/* 1. QR Hero Stage */}
        <div className="p-5 bg-[#f2f3ff]/55 flex flex-col items-center">
          {hasItems && activeItem ? (
            <>
              <div className="p-3 bg-white border border-[#c3c6d7] rounded-xl shadow-[0_2px_10px_rgba(19,27,46,0.05)]">
                <QrCanvas
                  value={qrPayload}
                  size={Math.min(config.qrSize, 260)}
                  errorCorrectionLevel={config.errorCorrection}
                  isBlankFlash={isBlankFlash}
                />
              </div>

              {/* Active Product Readout */}
              <div className="mt-4 text-center w-full max-w-sm">
                <div className="font-mono text-2xl font-bold tracking-tight text-[#131b2e] break-all">
                  {activeItem.code}
                </div>
                {activeItem.name && (
                  <p className="text-xs text-[#434655] mt-0.5 truncate">
                    {activeItem.name}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[#434655] tabular-nums">
                  <span>
                    Dòng{' '}
                    <strong className="font-mono text-[#131b2e]">
                      {activeIndex + 1}
                    </strong>
                    /{items.length}
                  </span>
                  <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
                  <span>
                    Số lượng:{' '}
                    <strong className="font-mono text-[#004ac6]">
                      {config.repeatByQuantity
                        ? `${displayUnit}/${itemQty}`
                        : `${itemQty}`}
                    </strong>
                  </span>
                  {qrPayload !== activeItem.code && (
                    <>
                      <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
                      <span className="font-mono text-[#434655] truncate max-w-[180px]">
                        QR: {qrPayload}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="w-52 h-52 rounded-xl border border-dashed border-[#c3c6d7] bg-white flex flex-col items-center justify-center text-center px-5">
              <p className="text-sm font-semibold text-[#131b2e]">
                Chưa có mã QR
              </p>
              <p className="text-xs text-[#434655] mt-1">
                Nhập file Excel hoặc gõ mã vào bảng bên trái để phát mã QR.
              </p>
            </div>
          )}

          {/* Media Transport Controls */}
          <div className="mt-5 w-full flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              disabled={!hasItems}
              onClick={onRestart}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#c3c6d7] bg-white text-[#434655] hover:text-[#131b2e] hover:bg-[#eaedff] disabled:opacity-40 transition-colors cursor-pointer"
              title="Chạy lại từ đầu (Phím R)"
              aria-label="Chạy lại từ đầu"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onJumpProductPrev}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#c3c6d7] bg-white text-[#434655] hover:text-[#131b2e] hover:bg-[#eaedff] disabled:opacity-40 transition-colors cursor-pointer"
              title={`Lùi ${config.rowStep} dòng sản phẩm`}
              aria-label="Sản phẩm trước"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onStepPrev}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#c3c6d7] bg-white text-[#131b2e] hover:bg-[#eaedff] disabled:opacity-40 transition-colors cursor-pointer"
              title="Bước trước (Phím ←)"
              aria-label="Bước trước"
            >
              <StepBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onTogglePlay}
              className={`h-9 px-5 inline-flex items-center justify-center gap-2 rounded-lg text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 shadow-xs cursor-pointer ${
                isPlaying
                  ? 'bg-[#996100] hover:bg-[#784b00]'
                  : 'bg-[#2563eb] hover:bg-[#004ac6]'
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
                  <span>Bắt đầu chạy</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onStepNext}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#c3c6d7] bg-white text-[#131b2e] hover:bg-[#eaedff] disabled:opacity-40 transition-colors cursor-pointer"
              title="Bước kế tiếp (Phím →)"
              aria-label="Bước kế tiếp"
            >
              <StepForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onJumpProductNext}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#c3c6d7] bg-white text-[#434655] hover:text-[#131b2e] hover:bg-[#eaedff] disabled:opacity-40 transition-colors cursor-pointer"
              title={`Nhảy tới ${config.rowStep} dòng sản phẩm`}
              aria-label="Sản phẩm kế tiếp"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateConfig({ beepEnabled: !config.beepEnabled })
              }
              className={`h-9 w-9 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                config.beepEnabled
                  ? 'border-[#004ac6]/40 bg-[#dbe1ff] text-[#003ea8]'
                  : 'border-[#c3c6d7] bg-white text-[#737686] hover:text-[#131b2e]'
              }`}
              title={
                config.beepEnabled
                  ? 'Tắt tiếng bíp chuyển mã'
                  : 'Bật tiếng bíp chuyển mã'
              }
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
              className={`h-9 w-9 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                config.loop
                  ? 'border-[#004ac6]/40 bg-[#dbe1ff] text-[#003ea8]'
                  : 'border-[#c3c6d7] bg-white text-[#737686] hover:text-[#131b2e]'
              }`}
              title={
                config.loop
                  ? 'Đang bật lặp vô hạn danh sách'
                  : 'Bật lặp lại khi hết danh sách'
              }
              aria-label="Lặp lại danh sách"
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. Playback & Step Configuration */}
        <div className="p-5 space-y-4 bg-white">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#131b2e]">
              Cấu hình phát & bước nhảy
            </h3>
            <span className="text-[11px] text-[#737686] font-mono">
              Space · ←/→ · F
            </span>
          </div>

          {/* Speed / Interval */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="interval-seconds"
                className="text-xs font-medium text-[#434655]"
              >
                Thời gian giữ mỗi mã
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
                      const clampedMs = Math.round(
                        Math.min(30000, Math.max(200, sec * 1000))
                      );
                      onUpdateConfig({ intervalMs: clampedMs });
                    }
                  }}
                  className="w-18 h-8 px-2 text-right font-mono text-xs font-semibold tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6]"
                />
                <span className="text-xs text-[#737686] font-mono">giây</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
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
                className="precision-slider flex-1 min-w-[120px]"
              />
              <div className="flex items-center gap-0.5 p-0.5 bg-[#eaedff] rounded-lg">
                {SPEED_PRESETS.map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onUpdateConfig({ intervalMs: ms })}
                    className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.intervalMs === ms
                        ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                        : 'text-[#434655] hover:text-[#131b2e]'
                    }`}
                  >
                    {ms / 1000}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step Jumps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3.5 border-t border-[#c3c6d7]/60">
            {/* Row Step */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="row-step-input"
                  className="text-xs font-medium text-[#434655]"
                >
                  Bước nhảy dòng
                </label>
                <span className="text-[11px] text-[#004ac6] font-mono font-semibold tabular-nums">
                  +{config.rowStep}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id="row-step-input"
                  type="number"
                  min={1}
                  max={500}
                  value={config.rowStep}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    onUpdateConfig({
                      rowStep:
                        Number.isNaN(val) || val < 1 ? 1 : Math.min(500, val),
                    });
                  }}
                  className="w-14 h-8 px-2 text-right font-mono text-xs font-semibold tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
                />
                <div className="flex items-center gap-0.5 p-0.5 bg-[#eaedff] rounded-lg">
                  {ROW_STEP_PRESETS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => onUpdateConfig({ rowStep: step })}
                      className={`px-1.5 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.rowStep === step
                          ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                          : 'text-[#434655] hover:text-[#131b2e]'
                      }`}
                    >
                      +{step}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quantity Repeat & Step */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#434655]">
                  Chế độ SL
                </span>
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-[#eaedff] rounded-lg">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ repeatByQuantity: true })}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.repeatByQuantity
                        ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                        : 'text-[#434655] hover:text-[#131b2e]'
                    }`}
                  >
                    Lặp SL
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ repeatByQuantity: false })}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      !config.repeatByQuantity
                        ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                        : 'text-[#434655] hover:text-[#131b2e]'
                    }`}
                  >
                    1 lần
                  </button>
                </div>
              </div>

              {config.repeatByQuantity ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={config.qtyStep}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      onUpdateConfig({
                        qtyStep:
                          Number.isNaN(val) || val < 1
                            ? 1
                            : Math.min(1000, val),
                      });
                    }}
                    aria-label="Bước nhảy số lượng"
                    className="w-14 h-8 px-2 text-right font-mono text-xs font-semibold tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
                  />
                  <div className="flex items-center gap-0.5 p-0.5 bg-[#eaedff] rounded-lg">
                    {QTY_STEP_PRESETS.map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => onUpdateConfig({ qtyStep: step })}
                        className={`px-1.5 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          config.qtyStep === step
                            ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                            : 'text-[#434655] hover:text-[#131b2e]'
                        }`}
                      >
                        +{step}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#737686] leading-snug pt-1">
                  Phát mỗi mã SP 1 lần duy nhất.
                </p>
              )}
            </div>
          </div>

          {/* QR Format & Blank Flash */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3.5 border-t border-[#c3c6d7]/60">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#434655]">
                Định dạng chuỗi QR
              </span>
              <div className="flex flex-wrap items-center gap-0.5 p-0.5 bg-[#eaedff] rounded-lg w-fit">
                {(
                  [
                    { id: 'code_only', label: 'Chỉ mã' },
                    { id: 'code_qty', label: 'Mã+SL' },
                    { id: 'code_seq', label: 'Mã+STT' },
                  ] as { id: QrFormatMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateConfig({ formatMode: mode.id })}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.formatMode === mode.id
                        ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                        : 'text-[#434655] hover:text-[#131b2e]'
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
                    className="text-[11px] text-[#737686]"
                  >
                    Phân cách:
                  </label>
                  <input
                    id="qr-delimiter"
                    type="text"
                    maxLength={4}
                    value={config.delimiter}
                    onChange={(e) =>
                      onUpdateConfig({ delimiter: e.target.value })
                    }
                    className="w-11 h-7 px-2 text-center font-mono text-xs bg-[#f2f3ff] border border-[#c3c6d7] rounded-md focus:bg-white focus:outline-none focus:border-[#004ac6]"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#434655]">
                Nháy trắng tách lượt
              </span>
              <div className="flex items-center gap-0.5 p-0.5 bg-[#eaedff] rounded-lg w-fit">
                {FLASH_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() =>
                      onUpdateConfig({ blankFlashMs: preset.value })
                    }
                    className={`px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.blankFlashMs === preset.value
                        ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                        : 'text-[#434655] hover:text-[#131b2e]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* QR Size & ECC */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3.5 border-t border-[#c3c6d7]/60">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#434655]">
                  Cỡ QR
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#004ac6] font-semibold">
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

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#434655]">
                Sửa lỗi (ECC)
              </span>
              <div className="flex items-center gap-0.5 p-0.5 bg-[#eaedff] rounded-lg w-fit">
                {(['L', 'M', 'Q', 'H'] as ErrorCorrectionLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdateConfig({ errorCorrection: lvl })}
                    className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.errorCorrection === lvl
                        ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                        : 'text-[#434655] hover:text-[#131b2e]'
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
