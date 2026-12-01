import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Check,
  Cloud,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  LogIn,
  Package,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { AutoClickProfile, RunnerConfig, TapPoint } from '../types';
import {
  buildCompactSyncPayload,
  downloadAndroidProjectZip,
  downloadAutoClickConfigJson,
  getAndroidProjectFiles,
} from '../utils/androidProjectGenerator';
import {
  APK_TEMPLATE_VERSION_NAME,
  compareSemver,
  fetchLatestApkRelease,
  formatBytes,
  normalizeGithubRepo,
  type ApkReleaseInfo,
} from '../utils/githubRelease';
import { buildQrPairUri } from '../utils/qrAuth';
import { QrCanvas } from './QrCanvas';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface AutoClickViewProps {
  profile: AutoClickProfile;
  runnerConfig: RunnerConfig;
  qrBatchTotalSteps: number;
  qrBatchProductCount: number;
  onUpdateProfile: (patch: Partial<AutoClickProfile>) => void;
  userEmail: string | null;
  qrSessionLabel?: string | null;
  syncChannelId: string;
  apkRepo: string;
  onChangeApkRepo: (repo: string) => void;
  onReleaseDetected: (release: ApkReleaseInfo | null) => void;
  cloudSyncStatus: CloudSyncStatus;
  lastSyncedAt: number | null;
  cloudSyncError: string | null;
  onSignInGoogle: () => void;
  onOpenAuthModal: () => void;
  onSyncNow: () => void;
  onRotateSyncChannel: () => void;
}

const SCREEN_PRESETS = [
  { label: '1080 × 2400 (Phổ biến)', w: 1080, h: 2400 },
  { label: '1080 × 2340 (FHD+)', w: 1080, h: 2340 },
  { label: '720 × 1600 (HD+)', w: 720, h: 1600 },
  { label: '1440 × 3200 (QHD+)', w: 1440, h: 3200 },
];

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'Chưa đồng bộ';
  return new Date(ts).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatReleaseDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AutoClickView({
  profile,
  runnerConfig,
  qrBatchTotalSteps,
  qrBatchProductCount,
  onUpdateProfile,
  userEmail,
  qrSessionLabel,
  syncChannelId,
  apkRepo,
  onChangeApkRepo,
  onReleaseDetected,
  cloudSyncStatus,
  lastSyncedAt,
  cloudSyncError,
  onSignInGoogle,
  onOpenAuthModal,
  onSyncNow,
  onRotateSyncChannel,
}: AutoClickViewProps) {
  const [selectedPointId, setSelectedPointId] = useState<string>(
    profile.points[0]?.id ?? ''
  );
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simCycle, setSimCycle] = useState(0);
  const [activeTapId, setActiveTapId] = useState<string | null>(null);

  const [repoInput, setRepoInput] = useState(apkRepo);
  const [releaseLoading, setReleaseLoading] = useState(false);
  const [latestRelease, setLatestRelease] = useState<ApkReleaseInfo | null>(
    null
  );
  const [releaseStatusMsg, setReleaseStatusMsg] = useState<string | null>(null);
  const [workflowOutdated, setWorkflowOutdated] = useState(false);

  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedChannel, setCopiedChannel] = useState(false);
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [activeCodeFile, setActiveCodeFile] = useState(
    'app/src/main/java/com/qrbatch/autoclick/AppUpdater.kt'
  );
  const [copiedCode, setCopiedCode] = useState(false);

  const screenRef = useRef<HTMLDivElement | null>(null);
  const simTimersRef = useRef<number[]>([]);

  useEffect(() => {
    setRepoInput(apkRepo);
  }, [apkRepo]);

  const checkGithubRelease = useCallback(
    async (targetRepo: string) => {
      const normalized = normalizeGithubRepo(targetRepo);
      if (!normalized) {
        setLatestRelease(null);
        setReleaseStatusMsg(
          'Nhập đúng dạng ten-tai-khoan/ten-repo (ví dụ: tonynguyenit2k/autoclick).'
        );
        onReleaseDetected(null);
        return;
      }

      setReleaseLoading(true);
      setReleaseStatusMsg(null);
      try {
        const res = await fetchLatestApkRelease(normalized);
        setLatestRelease(res.release);
        setReleaseStatusMsg(res.message ?? null);
        setWorkflowOutdated(Boolean(res.workflowOutdated));
        onReleaseDetected(res.release);
      } finally {
        setReleaseLoading(false);
      }
    },
    [onReleaseDetected]
  );

  useEffect(() => {
    if (apkRepo) {
      void checkGithubRelease(apkRepo);
    }
  }, [apkRepo, checkGithubRelease]);

  const effectiveIntervalMs = profile.syncWithQr
    ? runnerConfig.intervalMs
    : Math.max(200, profile.customIntervalMs);

  const effectiveTotalClicks = profile.syncWithQr
    ? Math.max(1, qrBatchTotalSteps)
    : Math.max(1, profile.customTotalClicks);

  const estimatedTotalSec = (
    (effectiveIntervalMs * effectiveTotalClicks + profile.startDelayMs) /
    1000
  ).toFixed(1);

  const hasNewerTemplateThanRelease =
    latestRelease !== null &&
    compareSemver(APK_TEMPLATE_VERSION_NAME, latestRelease.versionName) > 0;

  const syncPayload = useMemo(
    () =>
      buildCompactSyncPayload(
        profile,
        effectiveIntervalMs,
        effectiveTotalClicks
      ),
    [profile, effectiveIntervalMs, effectiveTotalClicks]
  );

  const syncJsonString = useMemo(
    () => JSON.stringify(syncPayload),
    [syncPayload]
  );

  const sourceFiles = useMemo(
    () =>
      getAndroidProjectFiles(
        profile,
        effectiveIntervalMs,
        effectiveTotalClicks,
        userEmail ? syncChannelId : '',
        apkRepo
      ),
    [
      profile,
      effectiveIntervalMs,
      effectiveTotalClicks,
      userEmail,
      syncChannelId,
      apkRepo,
    ]
  );

  const currentCodeFile = useMemo(
    () =>
      sourceFiles.find((f) => f.path === activeCodeFile) ?? sourceFiles[0],
    [sourceFiles, activeCodeFile]
  );

  const workflowFileContent = useMemo(
    () =>
      sourceFiles.find((f) => f.path === '.github/workflows/build-apk.yml')
        ?.content ?? '',
    [sourceFiles]
  );

  const handleCopyWorkflowYaml = async () => {
    if (!workflowFileContent) return;
    try {
      await navigator.clipboard.writeText(workflowFileContent);
      setCopiedWorkflow(true);
      window.setTimeout(() => setCopiedWorkflow(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const clearSimTimers = () => {
    simTimersRef.current.forEach((id) => window.clearTimeout(id));
    simTimersRef.current = [];
  };

  useEffect(() => {
    return () => clearSimTimers();
  }, []);

  useEffect(() => {
    if (!isSimulating || profile.points.length === 0) {
      clearSimTimers();
      setActiveTapId(null);
      return;
    }

    if (simCycle >= effectiveTotalClicks) {
      setIsSimulating(false);
      setActiveTapId(null);
      return;
    }

    let offset = 0;
    profile.points.forEach((pt) => {
      const startTimer = window.setTimeout(() => {
        setActiveTapId(pt.id);
      }, offset);
      const endTimer = window.setTimeout(() => {
        setActiveTapId((curr) => (curr === pt.id ? null : curr));
      }, offset + Math.max(120, pt.holdMs));

      simTimersRef.current.push(startTimer, endTimer);
      offset += Math.max(80, pt.holdMs) + Math.max(0, pt.afterDelayMs);
    });

    const nextCycleTimer = window.setTimeout(() => {
      setSimCycle((prev) => prev + 1);
    }, Math.max(effectiveIntervalMs, offset + 60));

    simTimersRef.current.push(nextCycleTimer);

    return () => clearSimTimers();
  }, [
    isSimulating,
    simCycle,
    effectiveIntervalMs,
    effectiveTotalClicks,
    profile.points,
  ]);

  const updatePointFromClientCoords = (
    pointId: string,
    clientX: number,
    clientY: number
  ) => {
    const rect = screenRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const xPct = Math.min(
      96,
      Math.max(4, ((clientX - rect.left) / rect.width) * 100)
    );
    const yPct = Math.min(
      96,
      Math.max(4, ((clientY - rect.top) / rect.height) * 100)
    );

    onUpdateProfile({
      points: profile.points.map((pt) =>
        pt.id === pointId
          ? {
              ...pt,
              xPercent: Math.round(xPct * 10) / 10,
              yPercent: Math.round(yPct * 10) / 10,
            }
          : pt
      ),
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId) return;
    updatePointFromClientCoords(draggingId, e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    setDraggingId(null);
  };

  const handleScreenClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingId) return;
    if (!selectedPointId && profile.points.length > 0) {
      updatePointFromClientCoords(profile.points[0].id, e.clientX, e.clientY);
      return;
    }
    if (selectedPointId) {
      updatePointFromClientCoords(selectedPointId, e.clientX, e.clientY);
    }
  };

  const handleAddPoint = () => {
    if (profile.points.length >= 20) return;
    const nextNum = profile.points.length + 1;
    const newPoint: TapPoint = {
      id: `tap-${Date.now()}`,
      label: nextNum === 2 ? 'Nút Quét tiếp' : `Điểm chạm ${nextNum}`,
      xPercent: Math.min(82, 35 + ((nextNum * 15) % 45)),
      yPercent: Math.max(20, 82 - (((nextNum - 1) * 12) % 50)),
      holdMs: 60,
      afterDelayMs: 120,
    };
    onUpdateProfile({ points: [...profile.points, newPoint] });
    setSelectedPointId(newPoint.id);
  };

  const handleUpdatePoint = (id: string, patch: Partial<TapPoint>) => {
    onUpdateProfile({
      points: profile.points.map((pt) =>
        pt.id === id ? { ...pt, ...patch } : pt
      ),
    });
  };

  const handleDeletePoint = (id: string) => {
    if (profile.points.length <= 1) return;
    const next = profile.points.filter((pt) => pt.id !== id);
    onUpdateProfile({ points: next });
    if (selectedPointId === id) {
      setSelectedPointId(next[0]?.id ?? '');
    }
  };

  const handleSaveAndCheckRepo = () => {
    const normalized = normalizeGithubRepo(repoInput);
    if (!normalized) {
      setReleaseStatusMsg(
        'Nhập đúng dạng ten-tai-khoan/ten-repo (ví dụ: tonynguyenit2k/autoclick).'
      );
      return;
    }
    setRepoInput(normalized);
    if (normalized !== apkRepo) {
      onChangeApkRepo(normalized);
    } else {
      void checkGithubRelease(normalized);
    }
  };

  const handleDownloadZip = async () => {
    setIsDownloadingZip(true);
    try {
      await downloadAndroidProjectZip(
        profile,
        effectiveIntervalMs,
        effectiveTotalClicks,
        userEmail ? syncChannelId : '',
        apkRepo
      );
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const handleCopyChannel = async () => {
    try {
      await navigator.clipboard.writeText(syncChannelId);
      setCopiedChannel(true);
      window.setTimeout(() => setCopiedChannel(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(syncJsonString);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleCopyCode = async () => {
    if (!currentCodeFile) return;
    try {
      await navigator.clipboard.writeText(currentCodeFile.content);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const toggleSimulation = () => {
    if (isSimulating) {
      setIsSimulating(false);
    } else {
      if (simCycle >= effectiveTotalClicks) {
        setSimCycle(0);
      }
      setIsSimulating(true);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Column: Interactive Android Screen & Tap Target Designer */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                Đặt điểm chạm trên màn hình Android
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Kéo chấm số hoặc chạm vào màn hình · {profile.screenWidth}×
                {profile.screenHeight}px
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsSimulating(false);
                  setSimCycle(0);
                }}
                className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                title="Đặt lại lượt mô phỏng"
                aria-label="Đặt lại mô phỏng"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleSimulation}
                className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isSimulating
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {isSimulating ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>
                      Dừng ({simCycle}/{effectiveTotalClicks})
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Chạy thử</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Interactive Phone Canvas */}
          <div className="p-5 flex flex-col items-center bg-slate-50/60 border-b border-slate-200">
            <div className="w-full flex items-center justify-between gap-2 mb-3">
              <label
                htmlFor="android-res-select"
                className="text-xs font-medium text-slate-600 flex items-center gap-1.5"
              >
                <Smartphone className="w-3.5 h-3.5 text-slate-500" />
                <span>Độ phân giải điện thoại:</span>
              </label>
              <select
                id="android-res-select"
                value={`${profile.screenWidth}x${profile.screenHeight}`}
                onChange={(e) => {
                  const [w, h] = e.target.value.split('x').map(Number);
                  if (w && h) {
                    onUpdateProfile({ screenWidth: w, screenHeight: h });
                  }
                }}
                className="h-8 px-2.5 text-xs font-mono bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
              >
                {SCREEN_PRESETS.map((res) => (
                  <option key={res.label} value={`${res.w}x${res.h}`}>
                    {res.label}
                  </option>
                ))}
              </select>
            </div>

            <div
              ref={screenRef}
              onClick={handleScreenClick}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="relative w-[224px] h-[448px] bg-slate-900 rounded-[26px] border-[6px] border-slate-800 shadow-sm overflow-hidden select-none cursor-crosshair touch-none"
            >
              <div className="px-4 pt-2 pb-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>QRBatch Overlay</span>
                <span>
                  {simCycle}/{effectiveTotalClicks}
                </span>
              </div>

              <div className="mx-5 mt-6 h-40 rounded-lg border border-dashed border-slate-600/80 flex items-center justify-center">
                <span className="text-[11px] text-slate-500 text-center px-3">
                  Vùng camera quét mã QR từ màn hình máy tính
                </span>
              </div>

              <div className="absolute bottom-8 left-5 right-5 h-10 rounded-lg border border-slate-700 bg-slate-800/70 flex items-center justify-center text-[11px] text-slate-400 pointer-events-none">
                Vùng nút Xác nhận / Quét tiếp
              </div>

              {profile.points.map((pt, idx) => {
                const isSelected = pt.id === selectedPointId;
                const isFiring = pt.id === activeTapId;

                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPointId(pt.id);
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as HTMLElement).setPointerCapture(
                        e.pointerId
                      );
                      setSelectedPointId(pt.id);
                      setDraggingId(pt.id);
                    }}
                    style={{
                      left: `${pt.xPercent}%`,
                      top: `${pt.yPercent}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold text-white border-2 transition-transform cursor-grab active:cursor-grabbing ${
                      isFiring
                        ? 'bg-emerald-500 border-white scale-125'
                        : isSelected
                          ? 'bg-blue-600 border-white scale-110'
                          : 'bg-blue-700/85 border-blue-200 hover:scale-105'
                    }`}
                    title={`${pt.label} (${Math.round((pt.xPercent / 100) * profile.screenWidth)}, ${Math.round((pt.yPercent / 100) * profile.screenHeight)})`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tap Points List */}
          <div className="p-5 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-800">
                Chuỗi điểm chạm trong mỗi nhịp ({profile.points.length})
              </span>
              <button
                type="button"
                disabled={profile.points.length >= 20}
                onClick={handleAddPoint}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm điểm</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {profile.points.map((pt, idx) => {
                const xPx = Math.round(
                  (pt.xPercent / 100) * profile.screenWidth
                );
                const yPx = Math.round(
                  (pt.yPercent / 100) * profile.screenHeight
                );
                const isSelected = pt.id === selectedPointId;

                return (
                  <div
                    key={pt.id}
                    onClick={() => setSelectedPointId(pt.id)}
                    className={`p-2.5 space-y-2 cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="w-5 h-5 rounded-full bg-blue-700 text-white font-mono text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={pt.label}
                          onChange={(e) =>
                            handleUpdatePoint(pt.id, { label: e.target.value })
                          }
                          className="w-full text-xs font-medium text-slate-900 bg-transparent focus:bg-white focus:px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-600 rounded"
                        />
                      </div>

                      <span className="font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                        X:{xPx} · Y:{yPx}
                      </span>

                      {profile.points.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePoint(pt.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          aria-label={`Xóa ${pt.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pl-7">
                      <label className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                        <span>Giữ (ms):</span>
                        <input
                          type="number"
                          min={25}
                          max={2000}
                          value={pt.holdMs}
                          onChange={(e) =>
                            handleUpdatePoint(pt.id, {
                              holdMs: Math.max(
                                25,
                                Number.parseInt(e.target.value, 10) || 60
                              ),
                            })
                          }
                          className="w-16 h-7 px-1.5 text-right font-mono text-xs tabular-nums bg-white border border-slate-200 rounded"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-1 text-[11px] text-slate-500">
                        <span>Trễ sau (ms):</span>
                        <input
                          type="number"
                          min={0}
                          max={5000}
                          value={pt.afterDelayMs}
                          onChange={(e) =>
                            handleUpdatePoint(pt.id, {
                              afterDelayMs: Math.max(
                                0,
                                Number.parseInt(e.target.value, 10) || 0
                              ),
                            })
                          }
                          className="w-16 h-7 px-1.5 text-right font-mono text-xs tabular-nums bg-white border border-slate-200 rounded"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Column: Direct APK Download, Firebase Sync & Timing */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 divide-y divide-slate-200 flex flex-col">
          {/* 1. Direct 1-Click APK Download & Auto-Update Release Channel */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold tracking-tight text-slate-900">
                  Tải trực tiếp file .APK & tự báo cập nhật (v{APK_TEMPLATE_VERSION_NAME})
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Gắn repo GitHub của bạn để bấm tải thẳng file{' '}
                  <span className="font-mono">.apk</span> ngay tại đây. Khi có
                  phiên bản mới, app đã cài trên Android sẽ tự hiện thông báo và
                  tải cài đặt cập nhật ngay trong ứng dụng.
                </p>
              </div>
            </div>

            {/* GitHub Repo Connector */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[220px] flex items-center bg-slate-50 border border-slate-200 rounded-lg px-3 focus-within:border-blue-600 focus-within:bg-white">
                <span className="text-xs text-slate-400 font-mono select-none">
                  github.com/
                </span>
                <input
                  type="text"
                  value={repoInput}
                  onChange={(e) => setRepoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveAndCheckRepo();
                  }}
                  placeholder="tonynguyenit2k/autoclick"
                  className="w-full h-9 text-xs font-mono text-slate-900 bg-transparent focus:outline-none"
                />
              </div>

              <button
                type="button"
                disabled={releaseLoading}
                onClick={handleSaveAndCheckRepo}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${releaseLoading ? 'animate-spin' : ''}`}
                />
                <span>Kiểm tra bản APK</span>
              </button>
            </div>

            {/* Live Release Card */}
            {latestRelease ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="shrink-0 bg-white p-1.5 rounded-lg border border-slate-200">
                  <QrCanvas
                    value={latestRelease.downloadUrl}
                    size={96}
                    errorCorrectionLevel="M"
                    showFrameGuides={false}
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-bold text-slate-900">
                      {latestRelease.assetName}
                    </span>
                    <span className="font-mono font-semibold text-blue-700">
                      {latestRelease.tagName}
                    </span>
                    {latestRelease.assetSizeBytes > 0 && (
                      <span className="text-slate-500 font-mono tabular-nums">
                        · {formatBytes(latestRelease.assetSizeBytes)}
                      </span>
                    )}
                    {latestRelease.publishedAt && (
                      <span className="text-slate-500 tabular-nums">
                        · {formatReleaseDate(latestRelease.publishedAt)}
                      </span>
                    )}
                  </div>

                  {(workflowOutdated || hasNewerTemplateThanRelease) && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                      <div className="flex items-start gap-1.5 text-xs font-medium text-amber-900">
                        <ArrowUpCircle className="w-3.5 h-3.5 shrink-0 text-amber-600 mt-0.5" />
                        <span>
                          {workflowOutdated ? (
                            <>
                              Tệp{' '}
                              <code className="font-mono font-semibold">
                                .github/workflows/build-apk.yml
                              </code>{' '}
                              trên GitHub đang là bản cũ (chưa có bước tự tạo
                              Release & giữ chữ ký APK), nên dù Actions chạy
                              xanh vẫn chưa ra bản v{APK_TEMPLATE_VERSION_NAME}.
                            </>
                          ) : (
                            <>
                              Bản mã nguồn mới v{APK_TEMPLATE_VERSION_NAME} đã
                              sẵn sàng — tải gói .zip bên dưới đẩy lên GitHub để
                              tự phát hành cập nhật.
                            </>
                          )}
                        </span>
                      </div>
                      {workflowOutdated && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyWorkflowYaml()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {copiedWorkflow ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Đã chép build-apk.yml mới</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Chép build-apk.yml mới</span>
                              </>
                            )}
                          </button>
                          {apkRepo && (
                            <a
                              href={`https://github.com/${apkRepo}/edit/main/.github/workflows/build-apk.yml`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Mở sửa trên GitHub</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <a
                      href={latestRelease.downloadUrl}
                      download={latestRelease.assetName}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải trực tiếp file .APK</span>
                    </a>
                    <a
                      href={latestRelease.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Xem trên GitHub</span>
                    </a>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Quét mã QR bên cạnh bằng camera điện thoại để tải thẳng tệp
                    .apk mà không cần giải nén.
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <p className="text-xs text-slate-700 leading-relaxed">
                  {releaseLoading
                    ? `Đang kiểm tra bản phát hành APK trên ${apkRepo}...`
                    : releaseStatusMsg ||
                      `Chưa có bản phát hành APK trên ${apkRepo}.`}
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  <strong>Mẹo khắc phục nhanh (Mac/Windows):</strong> Nếu bạn đã
                  đẩy code lên GitHub và thấy Actions chạy xanh nhưng vẫn chưa có
                  Release, đó là do thư mục ẩn{' '}
                  <code className="font-mono text-slate-700">.github/</code> bị ẩn
                  khi copy đè nên tệp{' '}
                  <code className="font-mono text-slate-700">build-apk.yml</code>{' '}
                  vẫn là bản cũ. Chỉ cần chép nội dung mới bên dưới và dán đè trực
                  tiếp trên GitHub rồi bấm <strong>Commit changes</strong>:
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyWorkflowYaml()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedWorkflow ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã chép build-apk.yml mới</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Chép build-apk.yml mới</span>
                      </>
                    )}
                  </button>
                  {apkRepo && (
                    <a
                      href={`https://github.com/${apkRepo}/edit/main/.github/workflows/build-apk.yml`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Mở sửa trên GitHub</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Source Package Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDownloadingZip}
                onClick={handleDownloadZip}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  latestRelease && !hasNewerTemplateThanRelease
                    ? 'text-slate-800 bg-white border border-slate-300 hover:bg-slate-50'
                    : 'text-white bg-slate-900 hover:bg-slate-800'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>
                  {isDownloadingZip
                    ? 'Đang đóng gói...'
                    : `Tải gói mã nguồn build APK v${APK_TEMPLATE_VERSION_NAME} (.zip)`}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadAutoClickConfigJson(
                    profile,
                    effectiveIntervalMs,
                    effectiveTotalClicks
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>Tải JSON</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCodePreview((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showCodePreview
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>
                  {showCodePreview ? 'Ẩn mã nguồn Kotlin' : 'Xem mã nguồn Kotlin'}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Live Firebase Cloud Sync for Android APK */}
          <div className="p-6 space-y-4">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-slate-900 flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Đồng bộ Firebase trực tiếp cho App Android</span>
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Mọi thay đổi bảng Excel, tốc độ chạy QR và điểm chạm được đẩy tự
                động lên Firebase. App <strong>QRBatch Auto Click</strong> tự lấy
                dữ liệu mới mỗi 4 giây (hoặc bấm{' '}
                <span className="font-mono">↻</span> trên thanh nổi) và cho phép
                tự chỉnh trực tiếp ngay trong app.
              </p>
            </div>

            {!userEmail && !qrSessionLabel ? (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-700 max-w-md">
                  Đăng nhập bằng <strong>Quét mã QR từ App Mobile</strong> hoặc{' '}
                  <strong>Google</strong> để bật đồng bộ Firebase và đăng nhập 1
                  chạm không cần mật khẩu.
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Đăng nhập Quét QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 text-blue-700" />
                    <span>Google</span>
                  </button>
                </div>
              </div>
            ) : !userEmail && qrSessionLabel ? (
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-bold text-emerald-900">
                    Đang kết nối phiên QR Mobile: {qrSessionLabel}
                  </div>
                  <div className="text-[11px] font-mono text-emerald-700">
                    Kênh: {syncChannelId} · Cập nhật lúc {formatSyncTime(lastSyncedAt)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenAuthModal}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Quản lý phiên QR</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span>
                    Tài khoản:{' '}
                    <strong className="text-slate-900">{userEmail}</strong>
                  </span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {cloudSyncStatus === 'syncing'
                      ? 'Đang đồng bộ lên Firebase...'
                      : cloudSyncStatus === 'error'
                        ? cloudSyncError || 'Lỗi đồng bộ Firebase'
                        : `Đã đồng bộ lúc ${formatSyncTime(lastSyncedAt)}`}
                  </span>
                </div>

                {/* Scannable Mobile QR Login Card */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-center gap-4">
                  <div className="p-2 bg-white border border-slate-200 rounded-lg shrink-0">
                    <QrCanvas
                      value={buildQrPairUri({
                        channelId: syncChannelId,
                        apkRepo,
                        accountLabel: userEmail ?? '',
                      })}
                      size={104}
                      errorCorrectionLevel="M"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                    <div className="text-xs font-bold text-slate-900">
                      Mã QR đăng nhập nhanh cho App Android
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Mở app <strong>QRBatch Auto Click</strong> trên điện thoại →
                      bấm <strong>Quét QR đăng nhập</strong> → đưa camera vào mã
                      này để tự động liên kết tài khoản và đồng bộ Firebase ngay.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Phóng to mã QR đăng nhập</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[200px] flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">
                      Mã kênh:
                    </span>
                    <code className="font-mono text-xs font-semibold text-slate-900 truncate">
                      {syncChannelId}
                    </code>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyChannel}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedChannel ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Chép mã kênh</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={cloudSyncStatus === 'syncing'}
                    onClick={onSyncNow}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        cloudSyncStatus === 'syncing' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Đồng bộ ngay</span>
                  </button>

                  <button
                    type="button"
                    onClick={onRotateSyncChannel}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    title="Tạo mã kênh mới nếu muốn hủy liên kết thiết bị cũ"
                  >
                    <span>Đổi mã kênh</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Sync Timing with QRBatch */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-slate-900">
                  Cấu hình nhịp chạm đồng bộ với bảng QR
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
                  <span>
                    Chu kỳ:{' '}
                    <strong className="font-mono text-slate-900">
                      {effectiveIntervalMs}ms
                    </strong>{' '}
                    ({(effectiveIntervalMs / 1000).toFixed(1)}s)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Tổng lượt:{' '}
                    <strong className="font-mono text-blue-700">
                      {effectiveTotalClicks} chạm
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Ước tính {estimatedTotalSec}s</span>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ syncWithQr: true })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    profile.syncWithQr
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Khớp bảng QR ({qrBatchProductCount} mã)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ syncWithQr: false })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    !profile.syncWithQr
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tùy chỉnh tay
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
              {!profile.syncWithQr && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Chu kỳ chạm (ms)
                    </label>
                    <input
                      type="number"
                      min={200}
                      max={30000}
                      step={100}
                      value={profile.customIntervalMs}
                      onChange={(e) =>
                        onUpdateProfile({
                          customIntervalMs: Math.max(
                            200,
                            Number.parseInt(e.target.value, 10) || 1200
                          ),
                        })
                      }
                      className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tổng số lượt chạm
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99999}
                      value={profile.customTotalClicks}
                      onChange={(e) =>
                        onUpdateProfile({
                          customTotalClicks: Math.max(
                            1,
                            Number.parseInt(e.target.value, 10) || 1
                          ),
                        })
                      }
                      className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Độ trễ khởi động (ms)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30000}
                  step={500}
                  value={profile.startDelayMs}
                  onChange={(e) =>
                    onUpdateProfile({
                      startDelayMs: Math.max(
                        0,
                        Number.parseInt(e.target.value, 10) || 0
                      ),
                    })
                  }
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Đếm ngược sau khi bấm Chạy trên điện thoại.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Độ lệch sau đổi QR (ms)
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  step={50}
                  value={profile.offsetAfterQrMs}
                  onChange={(e) =>
                    onUpdateProfile({
                      offsetAfterQrMs: Math.max(
                        0,
                        Number.parseInt(e.target.value, 10) || 0
                      ),
                    })
                  }
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Chờ camera nhận diện QR trước khi chạm.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rung tọa độ (px)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={profile.randomJitterPx}
                  onChange={(e) =>
                    onUpdateProfile({
                      randomJitterPx: Math.min(
                        20,
                        Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                      ),
                    })
                  }
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Dao động nhẹ quanh tâm điểm chạm (±px).
                </p>
              </div>
            </div>
          </div>

          {/* 4. Offline Fallback JSON */}
          <div className="p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="shrink-0">
              <QrCanvas
                value={syncJsonString}
                size={112}
                errorCorrectionLevel="M"
                showFrameGuides={false}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Đồng bộ dự phòng bằng JSON (khi không có Internet)
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Nếu điện thoại đang mất mạng, có thể sao chép chuỗi JSON này rồi
                  bấm <strong>Dán JSON dự phòng</strong> ngay trong app Android.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md truncate">
                  {syncJsonString}
                </code>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedJson ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Chép JSON</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Expandable Kotlin Source Inspector */}
      {showCodePreview && currentCodeFile && (
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex flex-wrap items-center gap-1.5">
              {sourceFiles.slice(0, 8).map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setActiveCodeFile(file.path)}
                  className={`px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    file.path === currentCodeFile.path
                      ? 'bg-slate-900 text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {file.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Sao chép file</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải cả dự án (.zip)</span>
              </button>
            </div>
          </div>

          <pre className="p-5 text-xs font-mono text-slate-100 bg-slate-950 overflow-x-auto max-h-[420px] leading-relaxed">
            <code>{currentCodeFile.content}</code>
          </pre>
        </section>
      )}
    </div>
  );
}
