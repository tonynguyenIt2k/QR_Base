import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  Download,
  ExternalLink,
  Keyboard,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { AutoClickProfile, RunnerConfig, TapPoint } from '../types';
import { downloadIosProjectZip } from '../utils/iosProjectGenerator';
import {
  fetchGithubAuthUrl,
  fetchGithubStatus,
  getAutoPushSnapshot,
  getSharedGithubSessionToken,
  setSharedGithubSessionToken,
  subscribeAutoPushState,
  tryAutoPushLatestApk,
  type AutoPushSnapshot,
  type GithubStatusResponse,
  type GithubUserProfile,
} from '../utils/githubPush';
import {
  APK_TEMPLATE_VERSION_NAME,
  compareSemver,
  fetchLatestApkRelease,
  formatBytes,
  normalizeGithubRepo,
  type ApkReleaseInfo,
} from '../utils/githubRelease';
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
  onOpenAccountSync: () => void;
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
  onOpenAccountSync,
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
  const [downloadingIosZip, setDownloadingIosZip] = useState(false);

  // Silent background GitHub auto-push state (session token kept strictly in memory)
  const [ghSessionToken, setGhSessionToken] = useState<string | null>(() =>
    getSharedGithubSessionToken()
  );
  const [ghStatus, setGhStatus] = useState<GithubStatusResponse | null>(null);
  const [ghConnecting, setGhConnecting] = useState(false);
  const [ghConnectError, setGhConnectError] = useState<string | null>(null);
  const [autoPushState, setAutoPushState] = useState<AutoPushSnapshot>(() =>
    getAutoPushSnapshot(apkRepo)
  );

  const screenRef = useRef<HTMLDivElement | null>(null);
  const simTimersRef = useRef<number[]>([]);

  useEffect(() => {
    setRepoInput(apkRepo);
    setAutoPushState(getAutoPushSnapshot(apkRepo));
  }, [apkRepo]);

  useEffect(() => {
    const normalized = normalizeGithubRepo(apkRepo);
    return subscribeAutoPushState((snapshot) => {
      if (!normalized || snapshot.repo === normalized) {
        setAutoPushState(snapshot);
      }
    });
  }, [apkRepo]);

  const refreshGithubStatus = useCallback(
    async (tokenOverride?: string | null) => {
      try {
        const tokenToUse =
          tokenOverride !== undefined ? tokenOverride : ghSessionToken;
        const status = await fetchGithubStatus(tokenToUse);
        setGhStatus(status);
      } catch {
        setGhStatus(null);
      }
    },
    [ghSessionToken]
  );

  useEffect(() => {
    void refreshGithubStatus();
  }, [refreshGithubStatus]);

  // Listen for GitHub OAuth popup completion
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const isAllowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');
      if (!isAllowedOrigin) return;

      const payload = event.data as {
        type?: string;
        sessionToken?: string;
        user?: GithubUserProfile;
        error?: string;
      } | null;
      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'GITHUB_OAUTH_SUCCESS') {
        const token =
          typeof payload.sessionToken === 'string'
            ? payload.sessionToken
            : null;
        setSharedGithubSessionToken(token);
        setGhSessionToken(token);
        setGhConnecting(false);
        setGhConnectError(null);
        if (payload.user) {
          setGhStatus((prev) => ({
            configured: true,
            connected: true,
            user: payload.user ?? null,
            scopes: prev?.scopes ?? ['repo', 'workflow'],
            callbackUrl:
              prev?.callbackUrl ??
              `${window.location.origin}/api/github/callback`,
          }));
        }
        void refreshGithubStatus(token);
      } else if (payload.type === 'GITHUB_OAUTH_ERROR') {
        setGhConnecting(false);
        setGhConnectError(
          payload.error || 'Không thể hoàn tất đăng nhập GitHub.'
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [refreshGithubStatus]);

  const checkGithubRelease = useCallback(
    async (targetRepo: string, force = false) => {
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
        const res = await fetchLatestApkRelease(normalized, { force });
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
      void checkGithubRelease(apkRepo, false);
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

  const triggerSilentAutoPush = useCallback(
    (forceRetry = false) => {
      const targetRepo = normalizeGithubRepo(apkRepo);
      if (!targetRepo) return;
      void tryAutoPushLatestApk({
        repo: targetRepo,
        profile,
        effectiveIntervalMs,
        effectiveTotalClicks,
        syncChannelId: userEmail || qrSessionLabel ? syncChannelId : '',
        sessionToken: ghSessionToken,
        forceRetry,
      });
    },
    [
      apkRepo,
      profile,
      effectiveIntervalMs,
      effectiveTotalClicks,
      userEmail,
      qrSessionLabel,
      syncChannelId,
      ghSessionToken,
    ]
  );

  // Automatically push to GitHub whenever connected and a newer APK template version exists
  useEffect(() => {
    if (!ghStatus?.connected || !apkRepo) return;
    if (releaseLoading) return;
    if (
      latestRelease !== null &&
      !hasNewerTemplateThanRelease &&
      !workflowOutdated
    ) {
      return;
    }
    triggerSilentAutoPush(false);
  }, [
    ghStatus?.connected,
    apkRepo,
    releaseLoading,
    latestRelease,
    hasNewerTemplateThanRelease,
    workflowOutdated,
    triggerSilentAutoPush,
  ]);

  // Auto-refresh APK release card once background GitHub Actions finishes building
  useEffect(() => {
    if (autoPushState.phase !== 'succeeded' || !autoPushState.repo) return;
    const timer = window.setTimeout(() => {
      void checkGithubRelease(autoPushState.repo, true);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [autoPushState.phase, autoPushState.repo, checkGithubRelease]);

  const handleConnectGithub = async () => {
    setGhConnectError(null);
    setGhConnecting(true);
    try {
      const { url } = await fetchGithubAuthUrl();
      const popup = window.open(
        url,
        'qrbatch_github_oauth',
        'width=620,height=720'
      );
      if (!popup) {
        setGhConnecting(false);
        setGhConnectError(
          'Trình duyệt đang chặn cửa sổ bật lên (popup). Hãy cho phép popup rồi thử lại.'
        );
      }
    } catch (err) {
      setGhConnecting(false);
      setGhConnectError(
        err instanceof Error
          ? err.message
          : 'Không thể mở cửa sổ đăng nhập GitHub.'
      );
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
      void checkGithubRelease(normalized, true);
    }
  };

  const handleDownloadIosZip = async () => {
    if (downloadingIosZip) return;
    setDownloadingIosZip(true);
    try {
      const activeChannel = userEmail || qrSessionLabel ? syncChannelId : '';
      await downloadIosProjectZip(activeChannel, apkRepo);
    } finally {
      setDownloadingIosZip(false);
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
    <div className="space-y-4 sm:space-y-5">
      {/* Stitch Workspace Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9]">
            Auto Click APK
          </h1>
          <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5 leading-relaxed">
            Đặt tọa độ điểm chạm trên màn hình Android, đồng bộ nhịp với bảng QR và tải trực tiếp file .APK v{APK_TEMPLATE_VERSION_NAME}.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setIsSimulating(false);
              setSimCycle(0);
            }}
            className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 sm:px-3 text-xs font-medium text-[#434655] dark:text-[#b6c2d9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại</span>
          </button>

          <button
            type="button"
            onClick={toggleSimulation}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs cursor-pointer ${
              isSimulating
                ? 'bg-[#996100] hover:bg-[#784b00] dark:bg-[#b45309] dark:hover:bg-[#92400e]'
                : 'bg-[#2563eb] hover:bg-[#004ac6] dark:bg-[#3b82f6] dark:hover:bg-[#2563eb]'
            }`}
          >
            {isSimulating ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>
                  Dừng mô phỏng ({simCycle}/{effectiveTotalClicks})
                </span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Chạy mô phỏng</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout (5 cols Phone Preview | 7 cols Tap Table + Timing + APK) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Left Column: Interactive Android Screen Coordinate Mapper */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] dark:shadow-none overflow-hidden lg:sticky lg:top-[76px]">
          <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-[#c3c6d7] dark:border-[#2a364f] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#004ac6] dark:text-[#60a5fa]" />
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Màn hình giả lập Android
                </h2>
                <p className="text-[11px] font-mono tabular-nums text-[#737686] dark:text-[#8494b2]">
                  {profile.screenWidth} × {profile.screenHeight} px
                </p>
              </div>
            </div>

            <select
              id="android-res-select"
              aria-label="Độ phân giải điện thoại"
              value={`${profile.screenWidth}x${profile.screenHeight}`}
              onChange={(e) => {
                const [w, h] = e.target.value.split('x').map(Number);
                if (w && h) {
                  onUpdateProfile({ screenWidth: w, screenHeight: h });
                }
              }}
              className="h-9 sm:h-8 px-2.5 text-xs font-mono bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#1c2740] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
            >
              {SCREEN_PRESETS.map((res) => (
                <option key={res.label} value={`${res.w}x${res.h}`}>
                  {res.label}
                </option>
              ))}
            </select>
          </div>

          {/* Interactive Stitch Coordinate Phone Frame */}
          <div className="p-4 sm:p-6 bg-[#f2f3ff]/60 dark:bg-[#0b1120]/70 flex flex-col items-center">
            <div
              ref={screenRef}
              onClick={handleScreenClick}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="relative w-[232px] sm:w-[248px] h-[448px] sm:h-[492px] max-w-full rounded-[32px] sm:rounded-[34px] border-[8px] border-[#131b2e] dark:border-[#334155] shadow-[0_18px_36px_-14px_rgba(19,27,46,0.28)] dark:shadow-[0_18px_36px_-12px_rgba(0,0,0,0.65)] overflow-hidden select-none cursor-crosshair touch-none coord-grid"
            >
              {/* Top Phone Status Bar + Notch */}
              <div className="relative px-4 pt-2 pb-1.5 flex items-center justify-between text-[10px] font-mono font-semibold text-[#434655] dark:text-[#b6c2d9] bg-white/75 dark:bg-[#111827]/85 border-b border-[#c3c6d7]/70 dark:border-[#2a364f] pointer-events-none">
                <span>QRBatch</span>
                <span className="absolute left-1/2 -translate-x-1/2 top-0 w-16 h-3.5 bg-[#131b2e] dark:bg-[#334155] rounded-b-xl" />
                <span className="tabular-nums text-[#004ac6] dark:text-[#60a5fa]">
                  {simCycle}/{effectiveTotalClicks}
                </span>
              </div>

              {/* Camera Scanner Reference Zone */}
              <div className="mx-5 mt-8 h-36 sm:h-40 rounded-xl border border-dashed border-[#737686]/50 dark:border-[#64748b]/60 bg-white/65 dark:bg-[#172033]/75 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
                <span className="text-[11px] font-medium text-[#434655] dark:text-[#cbd5e1]">
                  Vùng camera quét mã QR
                </span>
                <span className="text-[10px] text-[#737686] dark:text-[#94a3b8] mt-0.5">
                  Hướng vào màn hình máy tính
                </span>
              </div>

              {/* Target Confirm Button Reference Zone */}
              <div className="absolute bottom-9 left-5 right-5 h-11 rounded-xl border border-[#c3c6d7] dark:border-[#334155] bg-white/80 dark:bg-[#172033]/85 flex items-center justify-center text-[11px] font-medium text-[#434655] dark:text-[#cbd5e1] pointer-events-none">
                Vùng nút Xác nhận / Quét tiếp
              </div>

              {/* Bottom Android Gesture Pill */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-20 h-1 rounded-full bg-[#131b2e]/25 dark:bg-white/30 pointer-events-none" />

              {/* Draggable Tap Target Pins */}
              {profile.points.map((pt, idx) => {
                const isSelected = pt.id === selectedPointId;
                const isFiring = pt.id === activeTapId;

                return (
                  <div
                    key={pt.id}
                    style={{
                      left: `${pt.xPercent}%`,
                      top: `${pt.yPercent}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                  >
                    {isSelected && (
                      <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#131b2e] dark:bg-[#2563eb] text-white font-mono text-[10px] whitespace-nowrap shadow-xs tabular-nums">
                        {pt.xPercent}%, {pt.yPercent}%
                      </div>
                    )}
                    <button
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
                      className={`w-10 h-10 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold text-white border-2 transition-transform cursor-grab active:cursor-grabbing shadow-md touch-none ${
                        isFiring
                          ? 'bg-[#006c49] border-white scale-125'
                          : isSelected
                            ? 'bg-[#2563eb] border-white ring-4 ring-[#2563eb]/25 scale-110'
                            : 'bg-[#004ac6]/90 border-white hover:scale-105'
                      }`}
                      title={`${pt.label} (${Math.round((pt.xPercent / 100) * profile.screenWidth)}, ${Math.round((pt.yPercent / 100) * profile.screenHeight)})`}
                    >
                      {idx + 1}
                    </button>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-[#434655] dark:text-[#b6c2d9] text-center mt-3.5 sm:mt-4 max-w-xs leading-relaxed">
              Kéo thả trực tiếp chấm số hoặc chạm vào màn hình để dời điểm chạm đang chọn. Tọa độ lưu theo phần trăm (%) nên tương thích mọi kích thước màn hình.
            </p>
          </div>
        </section>

        {/* Right Column: Tap Points Table, Timing Sync & APK Releases */}
        <div className="lg:col-span-7 space-y-4 sm:space-y-5">
          {/* Card 1: Tabular Tap Points Editor */}
          <section className="bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] overflow-hidden">
            <div className="px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-[#c3c6d7] dark:border-[#2a364f] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Danh sách điểm chạm ({profile.points.length})
                </h2>
                <p className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">
                  Thứ tự chạm tự động lặp lại trong mỗi nhịp QR
                </p>
              </div>
              <button
                type="button"
                disabled={profile.points.length >= 20}
                onClick={handleAddPoint}
                className="inline-flex items-center gap-1 h-9 sm:h-8 px-3 text-xs font-semibold text-[#003ea8] dark:text-[#93c5fd] bg-[#dbe1ff]/65 dark:bg-[#1e3258] hover:bg-[#dbe1ff] dark:hover:bg-[#274070] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm điểm</span>
              </button>
            </div>

            <div className="overflow-x-auto table-scroll">
              <table className="w-full min-w-[540px] text-left border-collapse">
                <thead className="bg-[#f2f3ff] dark:bg-[#172033] border-b border-[#c3c6d7] dark:border-[#2a364f] text-[11px] font-semibold uppercase tracking-wider text-[#434655] dark:text-[#b6c2d9]">
                  <tr>
                    <th className="w-10 py-2.5 text-center">#</th>
                    <th className="py-2.5 px-3">Nhãn thao tác</th>
                    <th className="w-20 py-2.5 px-2 text-right">X (%)</th>
                    <th className="w-20 py-2.5 px-2 text-right">Y (%)</th>
                    <th className="w-22 py-2.5 px-2 text-right">Giữ (ms)</th>
                    <th className="w-22 py-2.5 px-2 text-right">Trễ (ms)</th>
                    <th className="w-10 py-2.5" aria-label="Xóa" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c3c6d7]/60 dark:divide-[#1f2a40] text-xs">
                  {profile.points.map((pt, idx) => {
                    const isSelected = pt.id === selectedPointId;
                    const xPx = Math.round(
                      (pt.xPercent / 100) * profile.screenWidth
                    );
                    const yPx = Math.round(
                      (pt.yPercent / 100) * profile.screenHeight
                    );

                    return (
                      <tr
                        key={pt.id}
                        onClick={() => setSelectedPointId(pt.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#dbe1ff]/40 dark:bg-[#1e3258]/60'
                            : 'bg-white dark:bg-[#111827] hover:bg-[#f2f3ff]/60 dark:hover:bg-[#172033]'
                        }`}
                      >
                        <td className="py-2 text-center">
                          <span
                            className={`w-6 h-6 rounded-full font-mono text-[11px] font-bold inline-flex items-center justify-center ${
                              isSelected
                                ? 'bg-[#2563eb] text-white'
                                : 'bg-[#eaedff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd]'
                            }`}
                          >
                            {idx + 1}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={pt.label}
                            onChange={(e) =>
                              handleUpdatePoint(pt.id, {
                                label: e.target.value,
                              })
                            }
                            aria-label={`Nhãn điểm chạm ${idx + 1}`}
                            className="w-full min-w-[110px] h-7 px-2 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-transparent border border-transparent hover:border-[#c3c6d7] dark:hover:border-[#2a364f] focus:bg-white dark:focus:bg-[#0b1120] focus:border-[#004ac6] dark:focus:border-[#60a5fa] focus:outline-none rounded-md"
                          />
                          <div className="px-2 text-[10px] font-mono tabular-nums text-[#737686] dark:text-[#8494b2]">
                            {xPx}px, {yPx}px
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min={4}
                            max={96}
                            step={0.5}
                            value={pt.xPercent}
                            onChange={(e) => {
                              const v = Number.parseFloat(e.target.value);
                              if (!Number.isNaN(v)) {
                                handleUpdatePoint(pt.id, {
                                  xPercent: Math.min(96, Math.max(4, v)),
                                });
                              }
                            }}
                            aria-label={`X phần trăm điểm ${idx + 1}`}
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-md text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            min={4}
                            max={96}
                            step={0.5}
                            value={pt.yPercent}
                            onChange={(e) => {
                              const v = Number.parseFloat(e.target.value);
                              if (!Number.isNaN(v)) {
                                handleUpdatePoint(pt.id, {
                                  yPercent: Math.min(96, Math.max(4, v)),
                                });
                              }
                            }}
                            aria-label={`Y phần trăm điểm ${idx + 1}`}
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-md text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                          />
                        </td>
                        <td className="py-2 px-2">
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
                            aria-label={`Giữ ms điểm ${idx + 1}`}
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-md text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                          />
                        </td>
                        <td className="py-2 px-2">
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
                            aria-label={`Trễ sau ms điểm ${idx + 1}`}
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-md text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                          />
                        </td>
                        <td className="py-2 text-center">
                          {profile.points.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeletePoint(pt.id);
                              }}
                              className="p-1.5 text-[#737686] dark:text-[#8494b2] hover:text-[#ba1a1a] dark:hover:text-[#fca5a5] hover:bg-[#ffdad6]/40 dark:hover:bg-[#3b1518] rounded-md transition-colors cursor-pointer"
                              aria-label={`Xóa ${pt.label}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Card 2: Timing Sync & QR Cycle */}
          <section className="bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Đồng bộ thời gian & Chu kỳ QR
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5 tabular-nums">
                  <span>
                    Chu kỳ:{' '}
                    <strong className="font-mono text-[#131b2e] dark:text-[#f1f5f9]">
                      {effectiveIntervalMs}ms
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#2a364f]">·</span>
                  <span>
                    Tổng lượt:{' '}
                    <strong className="font-mono text-[#004ac6] dark:text-[#60a5fa]">
                      {effectiveTotalClicks} chạm
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#2a364f]">·</span>
                  <span className="font-mono">~{estimatedTotalSec}s</span>
                </div>
              </div>

              <div className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ syncWithQr: true })}
                  className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    profile.syncWithQr
                      ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                      : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                  }`}
                >
                  Khớp QR ({qrBatchProductCount})
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ syncWithQr: false })}
                  className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    !profile.syncWithQr
                      ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white font-semibold shadow-xs'
                      : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                  }`}
                >
                  Tùy chỉnh tay
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {!profile.syncWithQr && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1">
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
                      className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1">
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
                      className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1">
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
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                />
                <p className="text-[11px] text-[#737686] dark:text-[#8494b2] mt-1">
                  Đếm ngược sau khi bấm Chạy trên điện thoại.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1">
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
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                />
                <p className="text-[11px] text-[#737686] dark:text-[#8494b2] mt-1">
                  Chờ camera nhận diện QR trước khi chạm.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9] mb-1">
                  Rung tọa độ (±px)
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
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                />
                <p className="text-[11px] text-[#737686] dark:text-[#8494b2] mt-1">
                  Dao động nhẹ quanh tâm điểm chạm.
                </p>
              </div>
            </div>
          </section>

          {/* Card 3: APK Release Download, GitHub Repo & Firebase Link */}
          <section className="bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] divide-y divide-[#c3c6d7]/80 dark:divide-[#2a364f] overflow-hidden">
            <div className="p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Tải ứng dụng Android (.APK) & Bàn phím iPhone (.IPA) — v{APK_TEMPLATE_VERSION_NAME}
                </h2>
                <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5 leading-relaxed">
                  Tải trực tiếp file <span className="font-mono">.apk</span> cho Android (Auto Click + Bàn phím bắn mã vạch) hoặc file <span className="font-mono">.ipa</span> cho iPhone (Bàn phím bắn mã + Enter).
                </p>
              </div>

              {/* GitHub Repo Input */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg px-3 focus-within:border-[#004ac6] dark:focus-within:border-[#60a5fa] focus-within:bg-white dark:focus-within:bg-[#0b1120]">
                  <span className="text-xs text-[#737686] dark:text-[#8494b2] font-mono select-none shrink-0">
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
                    className="w-full h-10 sm:h-9 text-sm sm:text-xs font-mono text-[#131b2e] dark:text-[#f1f5f9] bg-transparent focus:outline-none min-w-0"
                  />
                </div>

                <button
                  type="button"
                  disabled={releaseLoading}
                  onClick={handleSaveAndCheckRepo}
                  className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#004ac6] dark:text-[#60a5fa] ${releaseLoading ? 'animate-spin' : ''}`}
                  />
                  <span>Kiểm tra bản APK</span>
                </button>
              </div>

              {/* Live Release Card */}
              {latestRelease ? (
                <div className="p-3.5 sm:p-4 bg-[#f2f3ff]/70 dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl flex flex-col sm:flex-row items-center sm:items-center gap-4">
                  <div className="shrink-0 bg-white p-1.5 rounded-lg border border-[#c3c6d7] dark:border-[#334155]">
                    <QrCanvas
                      value={latestRelease.downloadUrl}
                      size={92}
                      errorCorrectionLevel="M"
                      showFrameGuides={false}
                    />
                  </div>

                  <div className="min-w-0 w-full flex-1 space-y-2 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-xs">
                      <span className="font-bold text-[#131b2e] dark:text-[#f1f5f9] break-all">
                        {latestRelease.assetName}
                      </span>
                      <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa]">
                        {latestRelease.tagName}
                      </span>
                      {latestRelease.assetSizeBytes > 0 && (
                        <span className="text-[#434655] dark:text-[#b6c2d9] font-mono tabular-nums">
                          · {formatBytes(latestRelease.assetSizeBytes)}
                        </span>
                      )}
                      {latestRelease.publishedAt && (
                        <span className="text-[#737686] dark:text-[#8494b2] tabular-nums">
                          · {formatReleaseDate(latestRelease.publishedAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 pt-0.5">
                      <a
                        href={latestRelease.downloadUrl}
                        download={latestRelease.assetName}
                        className="inline-flex items-center justify-center gap-2 h-10 sm:h-auto px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải trực tiếp file .APK</span>
                      </a>
                      <a
                        href={latestRelease.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-auto px-3 py-2 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Xem trên GitHub</span>
                      </a>
                    </div>
                    <p className="text-[11px] text-[#737686] dark:text-[#8494b2]">
                      Quét mã QR hoặc bấm nút Tải trực tiếp file .APK trên điện thoại Android.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-[#f2f3ff]/70 dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl">
                  <p className="text-xs text-[#131b2e] dark:text-[#f1f5f9] font-medium leading-relaxed">
                    {releaseLoading
                      ? `Đang kiểm tra bản phát hành APK trên ${apkRepo}...`
                      : releaseStatusMsg ||
                        `Chưa có bản phát hành APK trên ${apkRepo}.`}
                  </p>
                </div>
              )}

              {/* iPhone / iOS Custom Keyboard (.IPA) Section */}
              <div className="p-3.5 sm:p-4 bg-[#f2f3ff]/55 dark:bg-[#172033]/90 border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl space-y-3.5">
                <div className="flex flex-col sm:flex-row items-center sm:items-center gap-4">
                  {latestRelease?.iosDownloadUrl ? (
                    <div className="shrink-0 bg-white p-1.5 rounded-lg border border-[#c3c6d7] dark:border-[#334155]">
                      <QrCanvas
                        value={latestRelease.iosDownloadUrl}
                        size={92}
                        errorCorrectionLevel="M"
                        showFrameGuides={false}
                      />
                    </div>
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-[#dbe1ff] dark:bg-[#1e3258] text-[#004ac6] dark:text-[#60a5fa] flex items-center justify-center shrink-0">
                      <Keyboard className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0 w-full flex-1 space-y-2 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-xs">
                      <span className="font-bold text-[#131b2e] dark:text-[#f1f5f9] break-all">
                        {latestRelease?.iosAssetName || 'QRBatch-iOS-Keyboard.ipa'}
                      </span>
                      <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa]">
                        {latestRelease?.iosDownloadUrl
                          ? latestRelease.tagName
                          : `v${APK_TEMPLATE_VERSION_NAME}`}
                      </span>
                      {latestRelease?.iosAssetSizeBytes &&
                        latestRelease.iosAssetSizeBytes > 0 && (
                          <span className="text-[#434655] dark:text-[#b6c2d9] font-mono tabular-nums">
                            · {formatBytes(latestRelease.iosAssetSizeBytes)}
                          </span>
                        )}
                      {latestRelease?.iosDownloadUrl && latestRelease.publishedAt && (
                        <span className="text-[#737686] dark:text-[#8494b2] tabular-nums">
                          · {formatReleaseDate(latestRelease.publishedAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 pt-0.5">
                      {latestRelease?.iosDownloadUrl ? (
                        <a
                          href={latestRelease.iosDownloadUrl}
                          download={
                            latestRelease.iosAssetName || 'QRBatch-iOS-Keyboard.ipa'
                          }
                          className="inline-flex items-center justify-center gap-2 h-10 sm:h-auto px-4 py-2 text-xs font-semibold text-white bg-[#131b2e] hover:bg-[#1e293b] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Tải trực tiếp file .IPA</span>
                        </a>
                      ) : (
                        <span className="inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2 text-[11px] font-medium text-[#434655] dark:text-[#b6c2d9] bg-white/80 dark:bg-[#111827] border border-dashed border-[#c3c6d7] dark:border-[#334155] rounded-lg">
                          {autoPushState.phase === 'pushing' ||
                          autoPushState.phase === 'building' ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#004ac6] dark:text-[#60a5fa] shrink-0" />
                              <span>Đang biên dịch file .IPA trên macOS (~2 phút)...</span>
                            </>
                          ) : (
                            <span>
                              File .IPA sẽ xuất hiện ngay sau khi bản v{APK_TEMPLATE_VERSION_NAME} biên dịch xong trên GitHub.
                            </span>
                          )}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={downloadingIosZip}
                        onClick={() => void handleDownloadIosZip()}
                        className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-auto px-3 py-2 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {downloadingIosZip ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>Tải mã nguồn Swift (.zip)</span>
                      </button>
                    </div>

                    <p className="text-[11px] text-[#737686] dark:text-[#8494b2]">
                      {latestRelease?.iosDownloadUrl
                        ? 'Quét mã QR hoặc bấm nút Tải trực tiếp file .IPA trên iPhone (Bàn phím bắn mã vạch + Enter).'
                        : 'Đồng bộ danh sách sản phẩm từ Firebase và tự gõ đúng từng mã kèm phím Enter vào ô nhập trên iOS.'}
                    </p>
                  </div>
                </div>

                <ol className="text-[11px] text-[#434655] dark:text-[#b6c2d9] space-y-1 list-decimal list-inside leading-relaxed pt-2 border-t border-[#c3c6d7]/60 dark:border-[#2a364f]">
                  <li>
                    Cài <span className="font-mono font-semibold text-[#131b2e] dark:text-[#f1f5f9]">QRBatch-iOS-Keyboard.ipa</span> lên iPhone qua Sideloadly / AltStore / TrollStore (hoặc build file .zip bằng Xcode).
                  </li>
                  <li>
                    Vào <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Cài đặt → Cài đặt chung → Bàn phím → Thêm bàn phím mới → QRBatch Scanner</strong>, sau đó bật <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Cho phép truy cập đầy đủ</strong>.
                  </li>
                  <li>
                    Đăng nhập trong app QRBatch (Google / Email / QR), mở ô kiểm kê rồi giữ phím <strong className="text-[#131b2e] dark:text-[#f1f5f9]">🌐</strong> chọn QRBatch và bấm <strong className="text-[#131b2e] dark:text-[#f1f5f9]">▶ Tự bắn</strong>.
                  </li>
                </ol>
              </div>

              {/* Minimal discreet background auto-update status line (GitHub push UI hidden) */}
              {autoPushState.phase === 'pushing' && (
                <div className="flex items-center gap-2 text-xs text-[#003ea8] dark:text-[#93c5fd] bg-[#dbe1ff]/45 dark:bg-[#1e3258]/70 border border-[#004ac6]/20 dark:border-[#60a5fa]/30 rounded-lg px-3 py-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>
                    Đang tự động đẩy bản mới v{APK_TEMPLATE_VERSION_NAME} lên GitHub...
                  </span>
                </div>
              )}

              {autoPushState.phase === 'building' && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#005236] dark:text-[#6ee7b7] bg-[#6cf8bb]/25 dark:bg-[#0d2b22] border border-[#006c49]/25 dark:border-[#1b5e46] rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span className="truncate">
                      Đã tự động cập nhật v{APK_TEMPLATE_VERSION_NAME} — đang biên dịch file .APK & .IPA mới...
                    </span>
                  </div>
                  {(autoPushState.workflowRun?.htmlUrl ||
                    autoPushState.pushResult?.actionsUrl) && (
                    <a
                      href={
                        autoPushState.workflowRun?.htmlUrl ||
                        autoPushState.pushResult?.actionsUrl
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004ac6] dark:text-[#60a5fa] hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>Xem tiến trình</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}

              {(autoPushState.phase === 'error' || ghConnectError) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#93000a] dark:text-[#fca5a5] bg-[#ffdad6]/60 dark:bg-[#3b1518] border border-[#ba1a1a]/30 dark:border-[#f87171]/35 rounded-lg px-3 py-2">
                  <span className="min-w-0 flex-1">
                    {ghConnectError || autoPushState.error}
                  </span>
                  {ghStatus?.connected && (
                    <button
                      type="button"
                      onClick={() => triggerSilentAutoPush(true)}
                      className="text-[11px] font-semibold text-[#93000a] dark:text-[#fca5a5] underline hover:no-underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Thử lại
                    </button>
                  )}
                </div>
              )}

              {(hasNewerTemplateThanRelease || workflowOutdated) &&
                autoPushState.phase === 'idle' &&
                ghStatus?.configured &&
                !ghStatus.connected && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#434655] dark:text-[#b6c2d9] px-1">
                    <span>
                      Có bản v{APK_TEMPLATE_VERSION_NAME} mới sẵn sàng tự cập nhật lên GitHub.
                    </span>
                    <button
                      type="button"
                      disabled={ghConnecting}
                      onClick={() => void handleConnectGithub()}
                      className="inline-flex items-center gap-1 font-semibold text-[#004ac6] dark:text-[#60a5fa] hover:underline disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {ghConnecting && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      <span>
                        {ghConnecting
                          ? 'Đang kết nối GitHub...'
                          : 'Kết nối GitHub để tự đẩy'}
                      </span>
                    </button>
                  </div>
                )}
            </div>

            {/* Bottom Sync Link Row */}
            <div className="px-5 py-3.5 bg-[#f2f3ff]/55 dark:bg-[#172033]/75 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-[#004ac6] dark:text-[#60a5fa] shrink-0" />
                  <span className="truncate">
                    {userEmail
                      ? `Đang đồng bộ: ${userEmail}`
                      : qrSessionLabel
                        ? `Phiên QR Mobile: ${qrSessionLabel}`
                        : 'Chưa đăng nhập đồng bộ Firebase'}
                  </span>
                </div>
                <p className="text-[11px] text-[#434655] dark:text-[#b6c2d9] font-mono tabular-nums truncate">
                  {cloudSyncStatus === 'error'
                    ? cloudSyncError || 'Lỗi đồng bộ Firebase'
                    : cloudSyncStatus === 'syncing'
                      ? 'Đang đồng bộ dữ liệu...'
                      : lastSyncedAt
                        ? `Cập nhật ${formatSyncTime(lastSyncedAt)} · Kênh ${syncChannelId}`
                        : 'Quản lý tài khoản, mã kênh và JSON dự phòng.'}
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenAccountSync}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#003ea8] dark:text-[#93c5fd] bg-[#dbe1ff]/65 dark:bg-[#1e3258] hover:bg-[#dbe1ff] dark:hover:bg-[#274070] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Tài khoản & Đồng bộ</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
