import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpCircle,
  Check,
  Cloud,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  GitBranch,
  Loader2,
  LogOut,
  Package,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { AutoClickProfile, RunnerConfig, TapPoint } from '../types';
import {
  downloadAndroidProjectZip,
  downloadAutoClickConfigJson,
  getAndroidProjectFiles,
} from '../utils/androidProjectGenerator';
import {
  disconnectGithubSession,
  fetchGithubAuthUrl,
  fetchGithubStatus,
  fetchGithubWorkflowStatus,
  pushAndroidSourceToGithub,
  type GithubPushResult,
  type GithubStatusResponse,
  type GithubUserProfile,
  type GithubWorkflowRunStatus,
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

  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [copiedWorkflow, setCopiedWorkflow] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);
  const [activeCodeFile, setActiveCodeFile] = useState(
    'app/src/main/java/com/qrbatch/autoclick/MainActivity.kt'
  );
  const [copiedCode, setCopiedCode] = useState(false);

  // GitHub OAuth & 1-click Auto-Push state (session token kept strictly in React memory)
  const [ghSessionToken, setGhSessionToken] = useState<string | null>(null);
  const [ghStatus, setGhStatus] = useState<GithubStatusResponse | null>(null);
  const [ghConnecting, setGhConnecting] = useState(false);
  const [ghPushing, setGhPushing] = useState(false);
  const [ghPushError, setGhPushError] = useState<string | null>(null);
  const [ghPushResult, setGhPushResult] = useState<GithubPushResult | null>(null);
  const [ghWorkflowRun, setGhWorkflowRun] = useState<GithubWorkflowRunStatus | null>(null);
  const [copiedCallbackUrl, setCopiedCallbackUrl] = useState(false);

  const screenRef = useRef<HTMLDivElement | null>(null);
  const simTimersRef = useRef<number[]>([]);

  useEffect(() => {
    setRepoInput(apkRepo);
  }, [apkRepo]);

  const refreshGithubStatus = useCallback(async (tokenOverride?: string | null) => {
    try {
      const tokenToUse = tokenOverride !== undefined ? tokenOverride : ghSessionToken;
      const status = await fetchGithubStatus(tokenToUse);
      setGhStatus(status);
    } catch {
      setGhStatus(null);
    }
  }, [ghSessionToken]);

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
          typeof payload.sessionToken === 'string' ? payload.sessionToken : null;
        setGhSessionToken(token);
        setGhConnecting(false);
        setGhPushError(null);
        if (payload.user) {
          setGhStatus((prev) => ({
            configured: true,
            connected: true,
            user: payload.user ?? null,
            scopes: prev?.scopes ?? ['repo', 'workflow'],
            callbackUrl:
              prev?.callbackUrl ?? `${window.location.origin}/api/github/callback`,
          }));
        }
        void refreshGithubStatus(token);
      } else if (payload.type === 'GITHUB_OAUTH_ERROR') {
        setGhConnecting(false);
        setGhPushError(payload.error || 'Không thể hoàn tất đăng nhập GitHub.');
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

  const sourceFiles = useMemo(
    () =>
      getAndroidProjectFiles(
        profile,
        effectiveIntervalMs,
        effectiveTotalClicks,
        userEmail || qrSessionLabel ? syncChannelId : '',
        apkRepo
      ),
    [
      profile,
      effectiveIntervalMs,
      effectiveTotalClicks,
      userEmail,
      qrSessionLabel,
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

  const handleCopyCallbackUrl = async () => {
    const url =
      ghStatus?.callbackUrl || `${window.location.origin}/api/github/callback`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCallbackUrl(true);
      window.setTimeout(() => setCopiedCallbackUrl(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleConnectGithub = async () => {
    setGhPushError(null);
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
        setGhPushError(
          'Trình duyệt đang chặn cửa sổ bật lên (popup). Hãy cho phép popup cho trang này rồi bấm kết nối lại.'
        );
      }
    } catch (err) {
      setGhConnecting(false);
      setGhPushError(
        err instanceof Error
          ? err.message
          : 'Không thể mở cửa sổ đăng nhập GitHub.'
      );
    }
  };

  const handleDisconnectGithub = async () => {
    try {
      await disconnectGithubSession(ghSessionToken);
    } finally {
      setGhSessionToken(null);
      setGhPushResult(null);
      setGhWorkflowRun(null);
      setGhPushError(null);
      setGhStatus((prev) =>
        prev ? { ...prev, connected: false, user: null, scopes: [] } : prev
      );
    }
  };

  const handlePushToGithub = async () => {
    const targetRepo = normalizeGithubRepo(repoInput || apkRepo);
    if (!targetRepo) {
      setGhPushError(
        'Nhập đúng dạng ten-tai-khoan/ten-repo (ví dụ: tonynguyenit2k/autoclick) trước khi đẩy code.'
      );
      return;
    }
    if (targetRepo !== apkRepo) {
      onChangeApkRepo(targetRepo);
    }

    setGhPushing(true);
    setGhPushError(null);
    setGhWorkflowRun(null);
    try {
      const result = await pushAndroidSourceToGithub({
        sessionToken: ghSessionToken,
        repo: targetRepo,
        versionName: APK_TEMPLATE_VERSION_NAME,
        files: sourceFiles.map((f) => ({
          path: f.path,
          content: f.content,
        })),
      });
      setGhPushResult(result);
    } catch (err) {
      setGhPushError(
        err instanceof Error ? err.message : 'Đẩy mã nguồn lên GitHub thất bại.'
      );
    } finally {
      setGhPushing(false);
    }
  };

  // Poll GitHub Actions run automatically after pushing a new commit
  useEffect(() => {
    if (!ghPushResult || !ghStatus?.connected) return;
    let cancelled = false;
    let timerId: number | null = null;
    let attempts = 0;

    const poll = async () => {
      if (cancelled || attempts >= 45) return;
      attempts += 1;
      const run = await fetchGithubWorkflowStatus({
        sessionToken: ghSessionToken,
        repo: ghPushResult.repo,
        sha: ghPushResult.commitSha,
      });
      if (cancelled) return;
      if (run.found) {
        setGhWorkflowRun(run);
        if (run.status === 'completed') {
          if (run.conclusion === 'success') {
            window.setTimeout(() => {
              if (!cancelled) {
                void checkGithubRelease(ghPushResult.repo, true);
              }
            }, 3500);
          }
          return;
        }
      }
      timerId = window.setTimeout(() => {
        void poll();
      }, 8000);
    };

    timerId = window.setTimeout(() => {
      void poll();
    }, 3000);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [ghPushResult, ghStatus?.connected, ghSessionToken, checkGithubRelease]);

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

  const handleDownloadZip = async () => {
    setIsDownloadingZip(true);
    try {
      await downloadAndroidProjectZip(
        profile,
        effectiveIntervalMs,
        effectiveTotalClicks,
        userEmail || qrSessionLabel ? syncChannelId : '',
        apkRepo
      );
    } finally {
      setIsDownloadingZip(false);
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
      {/* Stitch Workspace Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-[#131b2e]">
            Auto Click APK
          </h1>
          <p className="text-xs text-[#434655] mt-0.5">
            Đặt tọa độ điểm chạm trên màn hình Android, đồng bộ nhịp với bảng QR và tải trực tiếp file .APK v{APK_TEMPLATE_VERSION_NAME}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsSimulating(false);
              setSimCycle(0);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-[#434655] bg-white border border-[#c3c6d7] rounded-lg hover:bg-[#f2f3ff] hover:text-[#131b2e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại</span>
          </button>

          <button
            type="button"
            onClick={toggleSimulation}
            className={`inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs cursor-pointer ${
              isSimulating
                ? 'bg-[#996100] hover:bg-[#784b00]'
                : 'bg-[#2563eb] hover:bg-[#004ac6]'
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Interactive Android Screen Coordinate Mapper */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-[#c3c6d7] shadow-[0_1px_2px_rgba(19,27,46,0.04)] overflow-hidden lg:sticky lg:top-[76px]">
          <div className="px-5 py-3.5 border-b border-[#c3c6d7] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#004ac6]" />
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e]">
                  Màn hình giả lập Android
                </h2>
                <p className="text-[11px] font-mono tabular-nums text-[#737686]">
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
              className="h-8 px-2.5 text-xs font-mono bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
            >
              {SCREEN_PRESETS.map((res) => (
                <option key={res.label} value={`${res.w}x${res.h}`}>
                  {res.label}
                </option>
              ))}
            </select>
          </div>

          {/* Interactive Stitch Coordinate Phone Frame */}
          <div className="p-6 bg-[#f2f3ff]/60 flex flex-col items-center">
            <div
              ref={screenRef}
              onClick={handleScreenClick}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="relative w-[248px] h-[492px] rounded-[34px] border-[8px] border-[#131b2e] shadow-[0_18px_36px_-14px_rgba(19,27,46,0.28)] overflow-hidden select-none cursor-crosshair touch-none coord-grid"
            >
              {/* Top Phone Status Bar + Notch */}
              <div className="relative px-4 pt-2 pb-1.5 flex items-center justify-between text-[10px] font-mono font-semibold text-[#434655] bg-white/75 border-b border-[#c3c6d7]/70 pointer-events-none">
                <span>QRBatch</span>
                <span className="absolute left-1/2 -translate-x-1/2 top-0 w-16 h-3.5 bg-[#131b2e] rounded-b-xl" />
                <span className="tabular-nums text-[#004ac6]">
                  {simCycle}/{effectiveTotalClicks}
                </span>
              </div>

              {/* Camera Scanner Reference Zone */}
              <div className="mx-5 mt-8 h-40 rounded-xl border border-dashed border-[#737686]/50 bg-white/65 flex flex-col items-center justify-center text-center px-4 pointer-events-none">
                <span className="text-[11px] font-medium text-[#434655]">
                  Vùng camera quét mã QR
                </span>
                <span className="text-[10px] text-[#737686] mt-0.5">
                  Hướng vào màn hình máy tính
                </span>
              </div>

              {/* Target Confirm Button Reference Zone */}
              <div className="absolute bottom-9 left-5 right-5 h-11 rounded-xl border border-[#c3c6d7] bg-white/80 flex items-center justify-center text-[11px] font-medium text-[#434655] pointer-events-none">
                Vùng nút Xác nhận / Quét tiếp
              </div>

              {/* Bottom Android Gesture Pill */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-20 h-1 rounded-full bg-[#131b2e]/25 pointer-events-none" />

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
                      <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#131b2e] text-white font-mono text-[10px] whitespace-nowrap shadow-xs tabular-nums">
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
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold text-white border-2 transition-transform cursor-grab active:cursor-grabbing shadow-md ${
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

            <p className="text-[11px] text-[#434655] text-center mt-4 max-w-xs leading-relaxed">
              Kéo thả trực tiếp chấm số hoặc nhấp vào màn hình để dời điểm chạm đang chọn. Tọa độ lưu theo phần trăm (%) nên tương thích mọi kích thước màn hình.
            </p>
          </div>
        </section>

        {/* Right Column: Tap Points Table, Timing Sync & APK Releases */}
        <div className="lg:col-span-7 space-y-5">
          {/* Card 1: Tabular Tap Points Editor */}
          <section className="bg-white rounded-xl border border-[#c3c6d7] shadow-[0_1px_2px_rgba(19,27,46,0.04)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#c3c6d7] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e]">
                  Danh sách điểm chạm ({profile.points.length})
                </h2>
                <p className="text-[11px] text-[#434655]">
                  Thứ tự chạm tự động lặp lại trong mỗi nhịp QR
                </p>
              </div>
              <button
                type="button"
                disabled={profile.points.length >= 20}
                onClick={handleAddPoint}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#003ea8] bg-[#dbe1ff]/65 hover:bg-[#dbe1ff] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm điểm</span>
              </button>
            </div>

            <div className="overflow-x-auto table-scroll">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#f2f3ff] border-b border-[#c3c6d7] text-[11px] font-semibold uppercase tracking-wider text-[#434655]">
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
                <tbody className="divide-y divide-[#c3c6d7]/60 text-xs">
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
                            ? 'bg-[#dbe1ff]/40'
                            : 'bg-white hover:bg-[#f2f3ff]/60'
                        }`}
                      >
                        <td className="py-2 text-center">
                          <span
                            className={`w-6 h-6 rounded-full font-mono text-[11px] font-bold inline-flex items-center justify-center ${
                              isSelected
                                ? 'bg-[#2563eb] text-white'
                                : 'bg-[#eaedff] text-[#003ea8]'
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
                            className="w-full min-w-[110px] h-7 px-2 text-xs font-medium text-[#131b2e] bg-transparent border border-transparent hover:border-[#c3c6d7] focus:bg-white focus:border-[#004ac6] focus:outline-none rounded-md"
                          />
                          <div className="px-2 text-[10px] font-mono tabular-nums text-[#737686]">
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
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-md text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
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
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-md text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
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
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-md text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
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
                            className="w-full h-8 px-2 text-right font-mono text-xs tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-md text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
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
                              className="p-1.5 text-[#737686] hover:text-[#ba1a1a] hover:bg-[#ffdad6]/40 rounded-md transition-colors cursor-pointer"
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
          <section className="bg-white rounded-xl border border-[#c3c6d7] shadow-[0_1px_2px_rgba(19,27,46,0.04)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e]">
                  Đồng bộ thời gian & Chu kỳ QR
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#434655] mt-0.5 tabular-nums">
                  <span>
                    Chu kỳ:{' '}
                    <strong className="font-mono text-[#131b2e]">
                      {effectiveIntervalMs}ms
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
                  <span>
                    Tổng lượt:{' '}
                    <strong className="font-mono text-[#004ac6]">
                      {effectiveTotalClicks} chạm
                    </strong>
                  </span>
                  <span aria-hidden="true" className="text-[#c3c6d7]">·</span>
                  <span className="font-mono">~{estimatedTotalSec}s</span>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#eaedff] rounded-lg">
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ syncWithQr: true })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    profile.syncWithQr
                      ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                      : 'text-[#434655] hover:text-[#131b2e]'
                  }`}
                >
                  Khớp bảng QR ({qrBatchProductCount} mã)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ syncWithQr: false })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    !profile.syncWithQr
                      ? 'bg-white text-[#004ac6] font-semibold shadow-xs'
                      : 'text-[#434655] hover:text-[#131b2e]'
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
                    <label className="block text-xs font-medium text-[#434655] mb-1">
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
                      className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#434655] mb-1">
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
                      className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-[#434655] mb-1">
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
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
                />
                <p className="text-[11px] text-[#737686] mt-1">
                  Đếm ngược sau khi bấm Chạy trên điện thoại.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#434655] mb-1">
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
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
                />
                <p className="text-[11px] text-[#737686] mt-1">
                  Chờ camera nhận diện QR trước khi chạm.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#434655] mb-1">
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
                  className="w-full h-9 px-3 text-right font-mono text-sm tabular-nums bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg text-[#131b2e] focus:bg-white focus:outline-none focus:border-[#004ac6]"
                />
                <p className="text-[11px] text-[#737686] mt-1">
                  Dao động nhẹ quanh tâm điểm chạm.
                </p>
              </div>
            </div>
          </section>

          {/* Card 3: APK Release Download, GitHub Repo & Firebase Link */}
          <section className="bg-white rounded-xl border border-[#c3c6d7] shadow-[0_1px_2px_rgba(19,27,46,0.04)] divide-y divide-[#c3c6d7]/80 overflow-hidden">
            <div className="p-5 space-y-4">
              <div>
                <h2 className="font-display text-sm font-bold text-[#131b2e]">
                  Cập nhật & Tải ứng dụng Android .APK (v{APK_TEMPLATE_VERSION_NAME})
                </h2>
                <p className="text-xs text-[#434655] mt-0.5 leading-relaxed">
                  Kết nối kho GitHub để tải thẳng file{' '}
                  <span className="font-mono">.apk</span>. Khi có bản mới, ứng dụng trên Android sẽ tự động báo và cài cập nhật ngay trong app.
                </p>
              </div>

              {/* GitHub Repo Input */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[210px] flex items-center bg-[#f2f3ff] border border-[#c3c6d7] rounded-lg px-3 focus-within:border-[#004ac6] focus-within:bg-white">
                  <span className="text-xs text-[#737686] font-mono select-none">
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
                    className="w-full h-9 text-xs font-mono text-[#131b2e] bg-transparent focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  disabled={releaseLoading}
                  onClick={handleSaveAndCheckRepo}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-[#131b2e] bg-white border border-[#c3c6d7] rounded-lg hover:bg-[#f2f3ff] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#004ac6] ${releaseLoading ? 'animate-spin' : ''}`}
                  />
                  <span>Kiểm tra bản APK</span>
                </button>
              </div>

              {/* Live Release Card */}
              {latestRelease ? (
                <div className="p-4 bg-[#f2f3ff]/70 border border-[#c3c6d7] rounded-xl flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="shrink-0 bg-white p-1.5 rounded-lg border border-[#c3c6d7]">
                    <QrCanvas
                      value={latestRelease.downloadUrl}
                      size={92}
                      errorCorrectionLevel="M"
                      showFrameGuides={false}
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-bold text-[#131b2e]">
                        {latestRelease.assetName}
                      </span>
                      <span className="font-mono font-bold text-[#004ac6]">
                        {latestRelease.tagName}
                      </span>
                      {latestRelease.assetSizeBytes > 0 && (
                        <span className="text-[#434655] font-mono tabular-nums">
                          · {formatBytes(latestRelease.assetSizeBytes)}
                        </span>
                      )}
                      {latestRelease.publishedAt && (
                        <span className="text-[#737686] tabular-nums">
                          · {formatReleaseDate(latestRelease.publishedAt)}
                        </span>
                      )}
                    </div>

                    {(workflowOutdated || hasNewerTemplateThanRelease) && (
                      <div className="p-3 bg-[#ffddb8]/50 border border-[#996100]/30 rounded-lg space-y-2">
                        <div className="flex items-start gap-1.5 text-xs font-medium text-[#2a1700]">
                          <ArrowUpCircle className="w-3.5 h-3.5 shrink-0 text-[#784b00] mt-0.5" />
                          <span>
                            {workflowOutdated ? (
                              <>
                                Tệp{' '}
                                <code className="font-mono font-semibold">
                                  .github/workflows/build-apk.yml
                                </code>{' '}
                                trên GitHub đang là bản cũ nên Actions chưa tạo Release mới. Bấm chép nội dung mới và cập nhật thẳng trên GitHub.
                              </>
                            ) : (
                              <>
                                Bản mã nguồn mới v{APK_TEMPLATE_VERSION_NAME} đã sẵn sàng — bấm đẩy thẳng lên GitHub hoặc tải gói .zip bên dưới để tự phát hành cập nhật.
                              </>
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {ghStatus?.connected ? (
                            <button
                              type="button"
                              disabled={ghPushing}
                              onClick={() => void handlePushToGithub()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                            >
                              {ghPushing ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Đang đẩy v{APK_TEMPLATE_VERSION_NAME}...</span>
                                </>
                              ) : (
                                <>
                                  <UploadCloud className="w-3.5 h-3.5" />
                                  <span>Đẩy v{APK_TEMPLATE_VERSION_NAME} lên GitHub ngay</span>
                                </>
                              )}
                            </button>
                          ) : ghStatus?.configured ? (
                            <button
                              type="button"
                              disabled={ghConnecting}
                              onClick={() => void handleConnectGithub()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#131b2e] hover:bg-[#283044] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {ghConnecting ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Đang mở GitHub...</span>
                                </>
                              ) : (
                                <>
                                  <GitBranch className="w-3.5 h-3.5" />
                                  <span>Kết nối GitHub để tự đẩy</span>
                                </>
                              )}
                            </button>
                          ) : null}

                          {workflowOutdated && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleCopyWorkflowYaml()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#784b00] hover:bg-[#653e00] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {copiedWorkflow ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Đã chép build-apk.yml</span>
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
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2a1700] bg-white border border-[#996100]/40 hover:bg-[#ffddb8]/40 rounded-md transition-colors whitespace-nowrap shrink-0"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  <span>Mở sửa trên GitHub</span>
                                </a>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <a
                        href={latestRelease.downloadUrl}
                        download={latestRelease.assetName}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải trực tiếp file .APK</span>
                      </a>
                      <a
                        href={latestRelease.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#131b2e] bg-white border border-[#c3c6d7] rounded-lg hover:bg-[#eaedff] transition-colors whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Xem trên GitHub</span>
                      </a>
                    </div>
                    <p className="text-[11px] text-[#737686]">
                      Quét mã QR bên cạnh bằng điện thoại để tải và cài đặt trực tiếp tệp .apk.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-[#f2f3ff]/70 border border-[#c3c6d7] rounded-xl space-y-2.5">
                  <p className="text-xs text-[#131b2e] font-medium leading-relaxed">
                    {releaseLoading
                      ? `Đang kiểm tra bản phát hành APK trên ${apkRepo}...`
                      : releaseStatusMsg ||
                        `Chưa có bản phát hành APK trên ${apkRepo}.`}
                  </p>
                  <p className="text-[11px] text-[#434655] leading-relaxed">
                    Nếu đã đẩy code lên GitHub và Actions chạy xanh nhưng chưa thấy Release, hãy dán đè tệp{' '}
                    <code className="font-mono text-[#131b2e]">
                      .github/workflows/build-apk.yml
                    </code>{' '}
                    mới trên GitHub rồi bấm <strong>Commit changes</strong>:
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyWorkflowYaml()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedWorkflow ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Đã chép build-apk.yml</span>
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
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#131b2e] bg-white border border-[#c3c6d7] hover:bg-[#eaedff] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Mở sửa trên GitHub</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* 1-Click Auto Push to GitHub Bar */}
              <div className="p-3.5 bg-[#faf8ff] border border-[#c3c6d7] rounded-xl space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="min-w-0 flex items-center gap-2.5">
                    {ghStatus?.connected && ghStatus.user?.avatarUrl ? (
                      <img
                        src={ghStatus.user.avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-full border border-[#c3c6d7] shrink-0"
                      />
                    ) : (
                      <span className="w-7 h-7 rounded-lg bg-[#dbe1ff] text-[#003ea8] flex items-center justify-center shrink-0">
                        <UploadCloud className="w-4 h-4" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#131b2e] truncate">
                        {ghStatus?.connected && ghStatus.user
                          ? `GitHub đã kết nối: @${ghStatus.user.login}`
                          : 'Tự động đẩy mã nguồn lên GitHub & Build APK'}
                      </p>
                      <p className="text-[11px] text-[#434655] truncate">
                        {ghStatus?.connected
                          ? `Bấm 1 nút để commit ${sourceFiles.length} tệp v${APK_TEMPLATE_VERSION_NAME} thẳng vào ${normalizeGithubRepo(repoInput || apkRepo) || 'kho GitHub'}.`
                          : ghStatus?.configured
                            ? 'Đăng nhập GitHub OAuth 1 lần để đẩy thẳng code mà không cần tải .zip thủ công.'
                            : 'Cần cấu hình GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET trong Secrets của AI Studio.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {ghStatus?.connected ? (
                      <>
                        <button
                          type="button"
                          disabled={ghPushing}
                          onClick={() => void handlePushToGithub()}
                          className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                        >
                          {ghPushing ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Đang đẩy code...</span>
                            </>
                          ) : (
                            <>
                              <UploadCloud className="w-3.5 h-3.5" />
                              <span>Đẩy v{APK_TEMPLATE_VERSION_NAME} lên GitHub</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={ghPushing}
                          onClick={() => void handleDisconnectGithub()}
                          title="Ngắt kết nối GitHub"
                          className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-[#434655] hover:text-[#ba1a1a] bg-white border border-[#c3c6d7] hover:border-[#ba1a1a]/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Ngắt</span>
                        </button>
                      </>
                    ) : ghStatus?.configured ? (
                      <button
                        type="button"
                        disabled={ghConnecting}
                        onClick={() => void handleConnectGithub()}
                        className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-[#131b2e] hover:bg-[#283044] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {ghConnecting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang mở GitHub...</span>
                          </>
                        ) : (
                          <>
                            <GitBranch className="w-3.5 h-3.5" />
                            <span>Kết nối GitHub</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleCopyCallbackUrl()}
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-[#003ea8] bg-[#dbe1ff]/70 hover:bg-[#dbe1ff] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedCallbackUrl ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép Callback URL</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Chép Callback URL</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {ghStatus && !ghStatus.configured && (
                  <div className="text-[11px] text-[#434655] bg-[#f2f3ff] border border-[#c3c6d7]/80 rounded-lg px-3 py-2 leading-relaxed">
                    Tạo GitHub OAuth App tại{' '}
                    <a
                      href="https://github.com/settings/developers"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#004ac6] font-medium hover:underline"
                    >
                      github.com/settings/developers
                    </a>{' '}
                    với Callback URL:{' '}
                    <code className="font-mono text-[#131b2e] break-all">
                      {ghStatus.callbackUrl}
                    </code>
                    , rồi gắn <code className="font-mono text-[#131b2e]">GITHUB_CLIENT_ID</code> và{' '}
                    <code className="font-mono text-[#131b2e]">GITHUB_CLIENT_SECRET</code> vào Secrets của AI Studio.
                  </div>
                )}

                {ghStatus && ghStatus.configured && !ghStatus.connected && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#434655] bg-[#f2f3ff] border border-[#c3c6d7]/80 rounded-lg px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-[#131b2e]">Callback URL: </span>
                      <code className="font-mono text-[#003ea8] break-all">
                        {ghStatus.callbackUrl}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCallbackUrl()}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#003ea8] bg-white border border-[#c3c6d7] hover:bg-[#dbe1ff]/50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedCallbackUrl ? (
                        <>
                          <Check className="w-3 h-3 text-[#006c49]" />
                          <span>Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Chép URL</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {ghPushError && (
                  <div className="text-xs text-[#93000a] bg-[#ffdad6]/60 border border-[#ba1a1a]/30 rounded-lg px-3 py-2">
                    {ghPushError}
                  </div>
                )}

                {ghPushResult && (
                  <div className="text-xs bg-[#6cf8bb]/25 border border-[#006c49]/30 rounded-lg px-3 py-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[#002113] font-medium">
                      <span>
                        Đã đẩy {ghPushResult.filesCount} tệp lên nhánh{' '}
                        <code className="font-mono font-bold">{ghPushResult.branch}</code> (
                        <a
                          href={ghPushResult.commitUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono underline text-[#004ac6]"
                        >
                          {ghPushResult.shortSha}
                        </a>
                        )
                      </span>
                      <a
                        href={ghWorkflowRun?.htmlUrl || ghPushResult.actionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#004ac6] hover:underline font-semibold"
                      >
                        <span>Xem Actions</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#005236]">
                      {ghWorkflowRun?.status === 'completed' ? (
                        ghWorkflowRun.conclusion === 'success' ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              GitHub Actions đã build xong bản phát hành APK mới! Đang tự động cập nhật liên kết tải.
                            </span>
                          </>
                        ) : (
                          <span className="text-[#93000a]">
                            GitHub Actions kết thúc với trạng thái: {ghWorkflowRun.conclusion || 'error'}. Hãy mở Xem Actions để kiểm tra log.
                          </span>
                        )
                      ) : (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>
                            {ghWorkflowRun?.status === 'in_progress'
                              ? 'GitHub Actions đang biên dịch file .APK (~2–3 phút)...'
                              : 'Đã kích hoạt GitHub Actions — đang chờ máy chủ build file .APK...'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Source ZIP / JSON / Kotlin Inspector */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isDownloadingZip}
                  onClick={handleDownloadZip}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    (latestRelease && !hasNewerTemplateThanRelease) || ghStatus?.connected
                      ? 'text-[#131b2e] bg-white border border-[#c3c6d7] hover:bg-[#f2f3ff]'
                      : 'text-white bg-[#131b2e] hover:bg-[#283044]'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>
                    {isDownloadingZip
                      ? 'Đang đóng gói...'
                      : `Tải mã nguồn v${APK_TEMPLATE_VERSION_NAME} (.zip)`}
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#131b2e] bg-white border border-[#c3c6d7] rounded-lg hover:bg-[#f2f3ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#434655]" />
                  <span>Tải JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCodePreview((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    showCodePreview
                      ? 'bg-[#131b2e] border-[#131b2e] text-white'
                      : 'bg-white border-[#c3c6d7] text-[#131b2e] hover:bg-[#f2f3ff]'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>
                    {showCodePreview ? 'Ẩn mã nguồn' : 'Xem mã nguồn Kotlin'}
                  </span>
                </button>
              </div>
            </div>

            {/* Bottom Sync Link Row */}
            <div className="px-5 py-3.5 bg-[#f2f3ff]/55 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-semibold text-[#131b2e] flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-[#004ac6] shrink-0" />
                  <span className="truncate">
                    {userEmail
                      ? `Đang đồng bộ: ${userEmail}`
                      : qrSessionLabel
                        ? `Phiên QR Mobile: ${qrSessionLabel}`
                        : 'Chưa đăng nhập đồng bộ Firebase'}
                  </span>
                </div>
                <p className="text-[11px] text-[#434655] font-mono tabular-nums truncate">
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#003ea8] bg-[#dbe1ff]/65 hover:bg-[#dbe1ff] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Tài khoản & Đồng bộ</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Expandable Kotlin Source Inspector */}
      {showCodePreview && currentCodeFile && (
        <section className="bg-white rounded-xl border border-[#c3c6d7] overflow-hidden shadow-[0_1px_2px_rgba(19,27,46,0.04)]">
          <div className="px-5 py-3 border-b border-[#c3c6d7] flex flex-wrap items-center justify-between gap-3 bg-[#f2f3ff]">
            <div className="flex flex-wrap items-center gap-1.5">
              {sourceFiles.slice(0, 8).map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setActiveCodeFile(file.path)}
                  className={`px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    file.path === currentCodeFile.path
                      ? 'bg-[#131b2e] text-white font-semibold'
                      : 'text-[#434655] hover:bg-[#dae2fd]'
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#131b2e] bg-white border border-[#c3c6d7] rounded-lg hover:bg-[#eaedff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#006c49]" />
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải cả dự án (.zip)</span>
              </button>
            </div>
          </div>

          <pre className="p-5 text-xs font-mono text-[#eef0ff] bg-[#131b2e] overflow-x-auto max-h-[420px] leading-relaxed">
            <code>{currentCodeFile.content}</code>
          </pre>
        </section>
      )}
    </div>
  );
}
