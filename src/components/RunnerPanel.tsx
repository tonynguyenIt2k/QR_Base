import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Maximize2,
  Pause,
  Play,
  QrCode,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ErrorCorrectionLevel,
  ProductItem,
  QrFormatMode,
  RunnerConfig,
} from '../types';
import type { CheckProgressSnapshot } from '../utils/firebaseSync';
import { copyTextToClipboard } from '../utils/compat';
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
  liveProgress?: CheckProgressSnapshot | null;
  onResumeFromProgress?: () => void;
  sessionJoinQrUri?: string;
  sessionJoinTitle?: string;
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
  liveProgress,
  onResumeFromProgress,
  sessionJoinQrUri,
  sessionJoinTitle,
}: RunnerPanelProps) {
  const [showJoinQrModal, setShowJoinQrModal] = useState(false);
  const [copiedJoinLink, setCopiedJoinLink] = useState(false);
  const hasItems = items.length > 0 && activeItem !== null;
  const itemQty = activeItem ? Math.max(1, activeItem.quantity) : 1;
  const displayUnit = Math.min(currentUnit, itemQty);
  const overallRatio =
    overallStepTotal > 0 ? Math.min(1, overallStepCurrent / overallStepTotal) : 0;

  const handleDownloadCurrent = () => {
    if (!activeItem) return;
    downloadQrPng(qrPayload, activeItem.code, config.errorCorrection);
  };

  const handleCopyJoinLink = async () => {
    if (!sessionJoinQrUri) return;
    const ok = await copyTextToClipboard(sessionJoinQrUri);
    if (ok) {
      setCopiedJoinLink(true);
      window.setTimeout(() => setCopiedJoinLink(false), 2000);
    }
  };

  return (
    <section className="bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] dark:shadow-none flex flex-col lg:h-[calc(100vh-100px)] lg:sticky lg:top-[76px] overflow-hidden">
      {/* Top Progress Hairline */}
      <div className="h-1 w-full bg-[#eaedff] dark:bg-[#1f2a40] overflow-hidden shrink-0">
        <div
          className="h-full bg-[#2563eb] dark:bg-[#3b82f6] origin-left transition-transform duration-150 ease-out"
          style={{ transform: `scaleX(${overallRatio})` }}
        />
      </div>

      {/* Card Header */}
      <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-[#c3c6d7]/80 dark:border-[#2a364f] flex items-center justify-between gap-2 sm:gap-3 bg-white dark:bg-[#111827] shrink-0">
        <div className="min-w-0">
          <h2 className="font-display text-[15px] font-bold text-[#131b2e] dark:text-[#f1f5f9] truncate">
            Trình phát mã QR
          </h2>
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5 tabular-nums">
            <span
              className={
                isPlaying
                  ? 'text-[#006c49] dark:text-[#6ee7b7] font-semibold'
                  : 'text-[#434655] dark:text-[#b6c2d9] font-medium'
              }
            >
              {isPlaying ? 'Đang chạy' : 'Tạm dừng'}
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#334155]">·</span>
            <span className="font-mono">
              {overallStepCurrent}/{overallStepTotal}
            </span>
            <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#334155]">·</span>
            <span className="font-mono">{(config.intervalMs / 1000).toFixed(1)}s</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {sessionJoinQrUri && (
            <button
              type="button"
              onClick={() => setShowJoinQrModal(true)}
              className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-semibold text-[#003ea8] dark:text-[#93c5fd] bg-[#dbe1ff]/70 dark:bg-[#1e3258] hover:bg-[#dbe1ff] dark:hover:bg-[#274070] border border-[#004ac6]/25 dark:border-[#60a5fa]/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Hiện mã QR để điện thoại khác quét tham gia phiên kiểm này"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR mời kiểm</span>
            </button>
          )}
          <button
            type="button"
            disabled={!hasItems}
            onClick={handleDownloadCurrent}
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] hover:bg-[#f2f3ff] dark:hover:bg-[#172033] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Tải ảnh PNG mã QR hiện tại"
            aria-label="Tải ảnh PNG mã QR hiện tại"
          >
            <Download className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            <span className="hidden sm:inline">PNG</span>
          </button>
          <button
            type="button"
            disabled={!hasItems}
            onClick={onOpenFullscreen}
            className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-[#f2f3ff] dark:bg-[#172033] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] border border-[#c3c6d7] dark:border-[#2a364f] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Mở chế độ quét toàn màn hình (Phím F)"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#004ac6] dark:text-[#60a5fa]" />
            <span className="sm:hidden">Phóng to</span>
            <span className="hidden sm:inline">Toàn màn hình</span>
          </button>
        </div>
      </div>

      {/* Session Join QR Modal */}
      {showJoinQrModal && sessionJoinQrUri && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#131b2e]/55 backdrop-blur-xs"
          onClick={() => setShowJoinQrModal(false)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#111827] rounded-2xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-xl p-5 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 text-left">
              <div>
                <h3 className="font-display text-base font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Quét QR tham gia phiên kiểm
                </h3>
                <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5">
                  {sessionJoinTitle || 'Phiên kiểm chung'} · Tiến độ {overallStepCurrent}/{overallStepTotal}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowJoinQrModal(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#434655] dark:text-[#b6c2d9] hover:bg-[#f2f3ff] dark:hover:bg-[#172033] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="inline-flex p-3.5 bg-white rounded-2xl border border-[#c3c6d7] shadow-xs mx-auto">
              <QrCanvas
                value={sessionJoinQrUri}
                size={208}
                errorCorrectionLevel="M"
              />
            </div>

            <p className="text-xs leading-relaxed text-[#434655] dark:text-[#b6c2d9]">
              Mở app <strong className="text-[#131b2e] dark:text-[#f1f5f9]">QRBatch</strong> trên Android hoặc iPhone → bấm{' '}
              <strong className="text-[#004ac6] dark:text-[#60a5fa]">Quét QR tham gia phiên kiểm</strong> để nhận ngay danh sách mã và kiểm tiếp tại vị trí hiện tại.
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyJoinLink()}
                className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold rounded-lg bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] cursor-pointer"
              >
                {copiedJoinLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#006c49] dark:text-[#6ee7b7]" />
                    <span>Đã chép liên kết</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Chép liên kết</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowJoinQrModal(false)}
                className="h-9 px-4 text-xs font-semibold rounded-lg bg-[#2563eb] hover:bg-[#004ac6] text-white cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto table-scroll divide-y divide-[#c3c6d7]/80 dark:divide-[#2a364f]">
        {/* Cross-Device Pause/Resume Handoff Banner */}
        {liveProgress &&
          hasItems &&
          liveProgress.totalSteps > 0 &&
          liveProgress.cursorIndex > 0 &&
          liveProgress.cursorIndex < overallStepTotal &&
          !isPlaying && (
            <div className="px-3.5 sm:px-5 py-2.5 bg-[#fef3c7]/65 dark:bg-[#451a03]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-[#92400e] dark:text-[#fcd34d] truncate">
                  {liveProgress.status === 'paused'
                    ? `Đang tạm dừng ở lượt ${liveProgress.cursorIndex}/${liveProgress.totalSteps}`
                    : `Tiến độ phiên: ${liveProgress.cursorIndex}/${liveProgress.totalSteps}`}
                </div>
                <div className="text-[11px] text-[#78350f]/85 dark:text-[#fde68a]/85 truncate">
                  {liveProgress.updatedBySource === 'android'
                    ? 'Android'
                    : liveProgress.updatedBySource === 'ios'
                      ? 'iPhone'
                      : 'Web'}{' '}
                  · {liveProgress.updatedByLabel}
                  {liveProgress.lastCode ? ` · ${liveProgress.lastCode}` : ''}
                </div>
              </div>
              {onResumeFromProgress && (
                <button
                  type="button"
                  onClick={onResumeFromProgress}
                  className="h-8 px-3 text-xs font-semibold text-white bg-[#b45309] hover:bg-[#92400e] rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  Tiếp từ lượt {Math.min(liveProgress.cursorIndex + 1, overallStepTotal)}
                </button>
              )}
            </div>
          )}

        {/* 1. QR Hero Stage */}
        <div className="p-3.5 sm:p-5 bg-[#f2f3ff]/55 dark:bg-[#0f172a]/70 flex flex-col items-center">
          {hasItems && activeItem ? (
            <>
              {/* QR Canvas always stays pure white for scanner reliability */}
              <div className="max-w-full p-2.5 sm:p-3 bg-white border border-[#c3c6d7] dark:border-[#334155] rounded-xl shadow-[0_2px_10px_rgba(19,27,46,0.05)] dark:shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
                <QrCanvas
                  value={qrPayload}
                  size={Math.min(config.qrSize, 260)}
                  errorCorrectionLevel={config.errorCorrection}
                  isBlankFlash={isBlankFlash}
                />
              </div>

              {/* Active Product Readout */}
              <div className="mt-3.5 sm:mt-4 text-center w-full max-w-sm">
                <div className="font-mono text-xl sm:text-2xl font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9] break-all">
                  {activeItem.code}
                </div>
                {activeItem.name && (
                  <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5 truncate">
                    {activeItem.name}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-[#434655] dark:text-[#b6c2d9] tabular-nums">
                  <span>
                    Dòng{' '}
                    <strong className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">
                      {activeIndex + 1}
                    </strong>
                    /{items.length}
                  </span>
                  <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#334155]">·</span>
                  <span>
                    Số lượng:{' '}
                    <strong className="font-mono text-[#004ac6] dark:text-[#60a5fa]">
                      {config.repeatByQuantity
                        ? `${displayUnit}/${itemQty}`
                        : `${itemQty}`}
                    </strong>
                  </span>
                  {qrPayload !== activeItem.code && (
                    <>
                      <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#334155]">·</span>
                      <span className="font-mono text-[#434655] dark:text-[#b6c2d9] truncate max-w-[180px]">
                        QR: {qrPayload}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="w-52 h-52 rounded-xl border border-dashed border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#111827] flex flex-col items-center justify-center text-center px-5">
              <p className="text-sm font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
                Chưa có mã QR
              </p>
              <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-1">
                Nhập file Excel hoặc gõ mã vào bảng bên trái để phát mã QR.
              </p>
            </div>
          )}

          {/* Media Transport Controls (44px touch hitboxes on mobile) */}
          <div className="mt-4 sm:mt-5 w-full flex flex-wrap items-center justify-center gap-2 sm:gap-1.5">
            <button
              type="button"
              disabled={!hasItems}
              onClick={onRestart}
              className="h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl sm:rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#172033] text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] disabled:opacity-40 transition-colors cursor-pointer"
              title="Chạy lại từ đầu (Phím R)"
              aria-label="Chạy lại từ đầu"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onJumpProductPrev}
              className="h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl sm:rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#172033] text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] disabled:opacity-40 transition-colors cursor-pointer"
              title={`Lùi ${config.rowStep} dòng sản phẩm`}
              aria-label="Sản phẩm trước"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onStepPrev}
              className="h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl sm:rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#172033] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] disabled:opacity-40 transition-colors cursor-pointer"
              title="Bước trước (Phím ←)"
              aria-label="Bước trước"
            >
              <StepBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onTogglePlay}
              className={`h-11 sm:h-9 px-5 inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-lg text-sm sm:text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 shadow-xs cursor-pointer ${
                isPlaying
                  ? 'bg-[#996100] hover:bg-[#784b00] dark:bg-[#b45309] dark:hover:bg-[#92400e]'
                  : 'bg-[#2563eb] hover:bg-[#004ac6] dark:bg-[#3b82f6] dark:hover:bg-[#2563eb]'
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
              className="h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl sm:rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#172033] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] disabled:opacity-40 transition-colors cursor-pointer"
              title="Bước kế tiếp (Phím →)"
              aria-label="Bước kế tiếp"
            >
              <StepForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!hasItems}
              onClick={onJumpProductNext}
              className="h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl sm:rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#172033] text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] disabled:opacity-40 transition-colors cursor-pointer"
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
              className={`h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl sm:rounded-lg border transition-colors cursor-pointer ${
                config.beepEnabled
                  ? 'border-[#004ac6]/40 dark:border-[#60a5fa]/45 bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd]'
                  : 'border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#172033] text-[#737686] dark:text-[#8494b2] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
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
              className={`h-11 w-11 sm:h-9 sm:w-9 inline-flex items-center justify-center rounded-xl sm:rounded-lg border transition-colors cursor-pointer ${
                config.loop
                  ? 'border-[#004ac6]/40 dark:border-[#60a5fa]/45 bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd]'
                  : 'border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#172033] text-[#737686] dark:text-[#8494b2] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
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
        <div className="p-3.5 sm:p-5 space-y-4 bg-white dark:bg-[#111827]">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
              Cấu hình phát & bước nhảy
            </h3>
            <span className="hidden sm:inline text-[11px] text-[#737686] dark:text-[#8494b2] font-mono">
              Space · ←/→ · F
            </span>
          </div>

          {/* Speed / Interval */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="interval-seconds"
                className="text-xs font-medium text-[#434655] dark:text-[#b6c2d9]"
              >
                Thời gian giữ mỗi mã
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="interval-seconds"
                  type="number"
                  inputMode="decimal"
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
                  className="w-20 sm:w-18 h-10 sm:h-8 px-2 text-right font-mono text-base sm:text-xs font-semibold tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#1c2740] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                />
                <span className="text-xs text-[#737686] dark:text-[#8494b2] font-mono">giây</span>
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
                className="precision-slider flex-1 min-w-[140px]"
              />
              <div className="w-full sm:w-auto grid grid-cols-5 sm:flex items-center gap-0.5 p-0.5 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
                {SPEED_PRESETS.map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => onUpdateConfig({ intervalMs: ms })}
                    className={`min-h-[34px] sm:min-h-0 px-2 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.intervalMs === ms
                        ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                        : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                    }`}
                  >
                    {ms / 1000}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Step Jumps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3.5 border-t border-[#c3c6d7]/60 dark:border-[#1f2a40]">
            {/* Row Step */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="row-step-input"
                  className="text-xs font-medium text-[#434655] dark:text-[#b6c2d9]"
                >
                  Bước nhảy dòng
                </label>
                <span className="text-[11px] text-[#004ac6] dark:text-[#60a5fa] font-mono font-semibold tabular-nums">
                  +{config.rowStep}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id="row-step-input"
                  type="number"
                  inputMode="numeric"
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
                  className="w-16 sm:w-14 h-10 sm:h-8 px-2 text-right font-mono text-base sm:text-xs font-semibold tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#1c2740] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                />
                <div className="flex-1 sm:flex-initial grid grid-cols-4 sm:flex items-center gap-0.5 p-0.5 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
                  {ROW_STEP_PRESETS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      onClick={() => onUpdateConfig({ rowStep: step })}
                      className={`min-h-[34px] sm:min-h-0 px-1.5 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        config.rowStep === step
                          ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                          : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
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
                <span className="text-xs font-medium text-[#434655] dark:text-[#b6c2d9]">
                  Chế độ SL
                </span>
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ repeatByQuantity: true })}
                    className={`min-h-[30px] sm:min-h-0 px-2.5 sm:px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.repeatByQuantity
                        ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                        : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                    }`}
                  >
                    Lặp SL
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ repeatByQuantity: false })}
                    className={`min-h-[30px] sm:min-h-0 px-2.5 sm:px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      !config.repeatByQuantity
                        ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                        : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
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
                    inputMode="numeric"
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
                    className="w-16 sm:w-14 h-10 sm:h-8 px-2 text-right font-mono text-base sm:text-xs font-semibold tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#1c2740] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                  />
                  <div className="flex-1 sm:flex-initial grid grid-cols-4 sm:flex items-center gap-0.5 p-0.5 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
                    {QTY_STEP_PRESETS.map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => onUpdateConfig({ qtyStep: step })}
                        className={`min-h-[34px] sm:min-h-0 px-1.5 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          config.qtyStep === step
                            ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                            : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                        }`}
                      >
                        +{step}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#737686] dark:text-[#8494b2] leading-snug pt-1">
                  Phát mỗi mã SP 1 lần duy nhất.
                </p>
              )}
            </div>
          </div>

          {/* QR Format & Blank Flash */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3.5 border-t border-[#c3c6d7]/60 dark:border-[#1f2a40]">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9]">
                Định dạng chuỗi QR
              </span>
              <div className="grid grid-cols-3 sm:flex items-center gap-0.5 p-0.5 bg-[#eaedff] dark:bg-[#172033] rounded-lg w-full sm:w-fit">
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
                    className={`min-h-[34px] sm:min-h-0 px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.formatMode === mode.id
                        ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                        : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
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
                    className="text-[11px] text-[#737686] dark:text-[#8494b2]"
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
                    className="w-12 h-9 sm:h-7 px-2 text-center font-mono text-base sm:text-xs bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] text-[#131b2e] dark:text-[#f1f5f9] rounded-md focus:bg-white dark:focus:bg-[#1c2740] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9]">
                Nháy trắng tách lượt
              </span>
              <div className="grid grid-cols-3 sm:flex items-center gap-0.5 p-0.5 bg-[#eaedff] dark:bg-[#172033] rounded-lg w-full sm:w-fit">
                {FLASH_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() =>
                      onUpdateConfig({ blankFlashMs: preset.value })
                    }
                    className={`min-h-[34px] sm:min-h-0 px-2 py-1 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.blankFlashMs === preset.value
                        ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                        : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* QR Size & ECC */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3.5 border-t border-[#c3c6d7]/60 dark:border-[#1f2a40]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#434655] dark:text-[#b6c2d9]">
                  Cỡ QR
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#004ac6] dark:text-[#60a5fa] font-semibold">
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
              <span className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9]">
                Sửa lỗi (ECC)
              </span>
              <div className="grid grid-cols-4 sm:flex items-center gap-0.5 p-0.5 bg-[#eaedff] dark:bg-[#172033] rounded-lg w-full sm:w-fit">
                {(['L', 'M', 'Q', 'H'] as ErrorCorrectionLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdateConfig({ errorCorrection: lvl })}
                    className={`min-h-[34px] sm:min-h-0 px-2.5 py-1 text-[11px] font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      config.errorCorrection === lvl
                        ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                        : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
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
