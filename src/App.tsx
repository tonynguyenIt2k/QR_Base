import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  ClipboardList,
  Cloud,
  Moon,
  Printer,
  QrCode,
  Smartphone,
  Sun,
  Table2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import type {
  ActiveView,
  AutoClickProfile,
  GridRow,
  ParsedWorkbook,
  ProductItem,
  RunnerConfig,
} from './types';
import {
  createBlankGridRow,
  createBlankGridRows,
  DEFAULT_SAMPLE_ITEMS,
  ensureSpreadsheetRows,
  gridRowsToProducts,
  isLikelyHeaderText,
  MIN_SPREADSHEET_ROWS,
  parseExcelFile,
  parsePositiveQuantity,
  productsToGridRows,
} from './utils/excel';
import {
  CHANNEL_OWNER_MISMATCH_CODE,
  QR_SESSION_INVALID_CODE,
  acceptSessionMembership,
  addMemberToCheckSession,
  computeQueueSignature,
  createCheckSession,
  deleteCheckSession,
  deleteSyncChannel,
  endCheckSession,
  fetchSyncChannelOnce,
  fetchUserWorkspaceAuthoritative,
  generateOwnerSecret,
  generateSyncChannelId,
  inviteSessionMember,
  isValidChannelIdFormat,
  isValidOwnerSecretFormat,
  publishCheckProgress,
  publishLiveRunSignal,
  publishSyncChannel,
  removeMemberFromCheckSession,
  removeSessionFromRegistry,
  removeSessionMember,
  saveUserWorkspace,
  subscribeCheckProgress,
  subscribeInvitedCheckSessions,
  subscribeLiveRunSignal,
  subscribeOpenerRegistryCheckSessions,
  subscribeOwnedCheckSessions,
  subscribeOwnedSessionMembers,
  subscribeSharedSessionsForEmail,
  subscribeSyncChannel,
  subscribeUserWorkspace,
  syncSessionRegistry,
  updateSyncChannelAsEditor,
  updateSyncChannelViaQrSession,
  type CheckProgressSnapshot,
  type CheckProgressStatus,
  type CheckSessionRecord,
  type LiveRunSignal,
  type SessionMembership,
  type SyncChannelSnapshot,
  type WorkspaceSnapshot,
} from './utils/firebaseSync';
import {
  DEFAULT_APK_GITHUB_REPO,
  normalizeGithubRepo,
  type ApkReleaseInfo,
} from './utils/githubRelease';
import { tryAutoPushLatestApk } from './utils/githubPush';
import { buildQrPayload, getTotalTicksForItem, playStepBeep } from './utils/qr';
import { buildSessionJoinQrUri, type QrLinkedSession } from './utils/qrAuth';
import { AccountSyncView } from './components/AccountSyncView';
import { AuthModal } from './components/AuthModal';
import { AutoClickView, type CloudSyncStatus } from './components/AutoClickView';
import {
  CheckSessionsView,
  type VisibleCheckSession,
} from './components/CheckSessionsView';
import { ExcelMappingModal } from './components/ExcelMappingModal';
import { FullscreenRunner } from './components/FullscreenRunner';
import { GuideView } from './components/GuideView';
import { MobileGoogleAuthScreen } from './components/MobileGoogleAuthScreen';
import { PrintGridView } from './components/PrintGridView';
import { ProductTable, type CellField } from './components/ProductTable';
import { RunnerPanel } from './components/RunnerPanel';
import { WelcomeScreen } from './components/WelcomeScreen';

const STORAGE_ITEMS_KEY = 'qrbatch_items_v1';
const STORAGE_CONFIG_KEY = 'qrbatch_config_v1';
const STORAGE_AUTOCLICK_KEY = 'qrbatch_autoclick_v1';
const STORAGE_CHANNEL_KEY = 'qrbatch_sync_channel_v1';
const STORAGE_APK_REPO_KEY = 'qrbatch_apk_repo_v1';
const STORAGE_WELCOME_SEEN_KEY = 'qrbatch_welcome_seen_v1';
const STORAGE_QR_SESSION_KEY = 'qrbatch_qr_session_v1';
const STORAGE_THEME_KEY = 'qrbatch_theme_v1';
const STORAGE_ACCOUNT_WORKSPACE_PREFIX = 'qrbatch_account_ws_v1:';
const STORAGE_QR_WORKSPACE_PREFIX = 'qrbatch_qr_ws_v1:';
const STORAGE_ACTIVE_SHARED_PREFIX = 'qrbatch_active_shared_v1:';

function loadInitialTheme(): 'light' | 'dark' {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

interface StoredScopedWorkspace {
  syncChannelId: string;
  apkRepo: string;
  ownerSecret?: string;
  items: ProductItem[];
  runnerConfig: RunnerConfig;
  autoClickProfile: AutoClickProfile;
  updatedAtMs: number | null;
}

function readScopedWorkspace(key: string): StoredScopedWorkspace | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredScopedWorkspace>;
    if (!parsed || typeof parsed !== 'object') return null;
    const syncChannelId =
      typeof parsed.syncChannelId === 'string' &&
      isValidChannelIdFormat(parsed.syncChannelId)
        ? parsed.syncChannelId
        : generateSyncChannelId();
    const apkRepo =
      typeof parsed.apkRepo === 'string' && normalizeGithubRepo(parsed.apkRepo)
        ? normalizeGithubRepo(parsed.apkRepo)
        : DEFAULT_APK_GITHUB_REPO;
    const ownerSecret =
      typeof parsed.ownerSecret === 'string' &&
      isValidOwnerSecretFormat(parsed.ownerSecret.trim())
        ? parsed.ownerSecret.trim()
        : undefined;
    const items = Array.isArray(parsed.items)
      ? (parsed.items as ProductItem[])
      : [];
    const runnerConfig: RunnerConfig =
      parsed.runnerConfig && typeof parsed.runnerConfig === 'object'
        ? { ...DEFAULT_CONFIG, ...parsed.runnerConfig }
        : DEFAULT_CONFIG;
    const autoClickProfile: AutoClickProfile =
      parsed.autoClickProfile &&
      typeof parsed.autoClickProfile === 'object' &&
      Array.isArray(parsed.autoClickProfile.points) &&
      parsed.autoClickProfile.points.length > 0
        ? { ...DEFAULT_AUTOCLICK_PROFILE, ...parsed.autoClickProfile }
        : DEFAULT_AUTOCLICK_PROFILE;

    return {
      syncChannelId,
      apkRepo,
      ownerSecret,
      items,
      runnerConfig,
      autoClickProfile,
      updatedAtMs:
        typeof parsed.updatedAtMs === 'number' ? parsed.updatedAtMs : null,
    };
  } catch {
    return null;
  }
}

function writeScopedWorkspace(
  key: string,
  data: StoredScopedWorkspace
): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function buildWorkspaceSignature(params: {
  syncChannelId: string;
  apkRepo: string;
  items: ProductItem[];
  runnerConfig: RunnerConfig;
  autoClickProfile: AutoClickProfile;
}): string {
  return JSON.stringify({
    syncChannelId: params.syncChannelId,
    apkRepo: params.apkRepo,
    items: params.items,
    runnerConfig: params.runnerConfig,
    autoClickProfile: params.autoClickProfile,
  });
}

const DEFAULT_AUTOCLICK_PROFILE: AutoClickProfile = {
  screenWidth: 1080,
  screenHeight: 2400,
  syncWithQr: true,
  customIntervalMs: 1200,
  customTotalClicks: 15,
  startDelayMs: 3000,
  offsetAfterQrMs: 250,
  randomJitterPx: 3,
  points: [
    {
      id: 'tap-default-1',
      label: 'Nút Xác nhận',
      xPercent: 50,
      yPercent: 86,
      holdMs: 60,
      afterDelayMs: 0,
    },
  ],
};

const DEFAULT_CONFIG: RunnerConfig = {
  intervalMs: 1200,
  rowStep: 1,
  repeatByQuantity: true,
  qtyStep: 1,
  blankFlashMs: 150,
  formatMode: 'code_only',
  delimiter: '|',
  loop: false,
  beepEnabled: true,
  qrSize: 250,
  errorCorrection: 'M',
};

function loadInitialGridRows(): GridRow[] {
  try {
    const raw = localStorage.getItem(STORAGE_ITEMS_KEY);
    if (!raw) return createBlankGridRows(MIN_SPREADSHEET_ROWS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return createBlankGridRows(MIN_SPREADSHEET_ROWS);
      }
      return productsToGridRows(parsed as ProductItem[]);
    }
  } catch {
    // Fallback to clean blank spreadsheet rows
  }
  return createBlankGridRows(MIN_SPREADSHEET_ROWS);
}

function loadInitialConfig(): RunnerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch {
    // Fallback to default config
  }
  return DEFAULT_CONFIG;
}

function loadInitialAutoClickProfile(): AutoClickProfile {
  try {
    const raw = localStorage.getItem(STORAGE_AUTOCLICK_KEY);
    if (!raw) return DEFAULT_AUTOCLICK_PROFILE;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.points) && parsed.points.length > 0) {
      return { ...DEFAULT_AUTOCLICK_PROFILE, ...parsed };
    }
  } catch {
    // Fallback to default profile
  }
  return DEFAULT_AUTOCLICK_PROFILE;
}

function loadInitialSyncChannelId(): string {
  try {
    const raw = localStorage.getItem(STORAGE_CHANNEL_KEY);
    if (raw && isValidChannelIdFormat(raw)) return raw;
  } catch {
    // Fallback to newly generated channel ID
  }
  const fresh = generateSyncChannelId();
  try {
    localStorage.setItem(STORAGE_CHANNEL_KEY, fresh);
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

function loadInitialApkRepo(): string {
  try {
    const raw = localStorage.getItem(STORAGE_APK_REPO_KEY);
    if (raw) {
      const norm = normalizeGithubRepo(raw);
      if (norm) return norm;
    }
  } catch {
    // Fallback to default repo
  }
  return DEFAULT_APK_GITHUB_REPO;
}

function loadInitialShowWelcome(): boolean {
  try {
    return localStorage.getItem(STORAGE_WELCOME_SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

function loadInitialQrSession(): QrLinkedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_QR_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QrLinkedSession>;
    if (
      parsed &&
      typeof parsed.channelId === 'string' &&
      isValidChannelIdFormat(parsed.channelId)
    ) {
      const validSessionId =
        typeof parsed.sessionId === 'string' &&
        /^qrs_[a-zA-Z0-9_-]{20,60}$/.test(parsed.sessionId)
          ? parsed.sessionId
          : undefined;
      return {
        channelId: parsed.channelId,
        sessionId: validSessionId,
        accountLabel:
          typeof parsed.accountLabel === 'string' && parsed.accountLabel
            ? parsed.accountLabel
            : `Mobile (${parsed.channelId.slice(0, 10)})`,
        apkRepo: typeof parsed.apkRepo === 'string' ? parsed.apkRepo : undefined,
        linkedAt:
          typeof parsed.linkedAt === 'number' ? parsed.linkedAt : Date.now(),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export default function App() {
  const [isMobileGoogleAuth, setIsMobileGoogleAuth] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      new URLSearchParams(window.location.search).get('mobile_auth') === 'google'
    );
  });
  const [showWelcome, setShowWelcome] = useState<boolean>(
    loadInitialShowWelcome
  );
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(loadInitialTheme);
  const [qrSession, setQrSession] = useState<QrLinkedSession | null>(
    loadInitialQrSession
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      const metaTheme = document.getElementById('meta-theme-color');
      if (metaTheme) {
        metaTheme.setAttribute(
          'content',
          theme === 'dark' ? '#0b1120' : '#faf8ff'
        );
      }
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [activeView, setActiveView] = useState<ActiveView>('runner');
  const [mobileRunnerPane, setMobileRunnerPane] = useState<'runner' | 'table'>(
    'runner'
  );
  const [gridRows, setGridRows] = useState<GridRow[]>(loadInitialGridRows);
  const [previousGridRows, setPreviousGridRows] = useState<GridRow[] | null>(
    null
  );
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [isTableExpanded, setIsTableExpanded] = useState(false);

  const [config, setConfig] = useState<RunnerConfig>(loadInitialConfig);
  const [autoClickProfile, setAutoClickProfile] = useState<AutoClickProfile>(
    loadInitialAutoClickProfile
  );
  const [syncChannelId, setSyncChannelId] = useState<string>(
    loadInitialSyncChannelId
  );
  const [ownerSecret, setOwnerSecret] = useState<string>('');
  const [apkRepo, setApkRepo] = useState<string>(loadInitialApkRepo);
  const [detectedRelease, setDetectedRelease] = useState<ApkReleaseInfo | null>(
    null
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hydratedUid, setHydratedUid] = useState<string | null>(null);
  const [qrHydratedChannel, setQrHydratedChannel] = useState<string | null>(
    null
  );
  const cloudHydrated = Boolean(authUser && hydratedUid === authUser.uid);
  const [cloudSyncStatus, setCloudSyncStatus] =
    useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [tickIndex, setTickIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [remoteRunLock, setRemoteRunLock] = useState<{
    runId: string;
    stepDrivenByApp: boolean;
    stepIndex: number;
    totalCycles: number;
    waitingCountdown: boolean;
  } | null>(null);
  const lastHandledLiveRunKeyRef = useRef<string>('');
  const remoteRunWatchdogRef = useRef<number | null>(null);
  const remoteFastStartTimerRef = useRef<number | null>(null);
  const [isBlankFlash, setIsBlankFlash] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [pendingWorkbook, setPendingWorkbook] = useState<ParsedWorkbook | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const flashTimeoutRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const qrSyncTimerRef = useRef<number | null>(null);
  const lastSyncedSignatureRef = useRef<string>('');
  const lastQrSyncedSignatureRef = useRef<string>('');
  const lastPublishedReleaseRef = useRef<string>('');
  const activeSyncUidRef = useRef<string | null>(null);
  const activeQrChannelRef = useRef<string | null>(null);
  const inFlightWorkspacePushRef = useRef<Promise<void> | null>(null);

  // Account-based session members & cross-device pause/resume progress
  const [ownedMembers, setOwnedMembers] = useState<SessionMembership[]>([]);
  const [sharedSessions, setSharedSessions] = useState<SessionMembership[]>([]);
  const [activeSharedSession, setActiveSharedSession] =
    useState<SessionMembership | null>(null);
  const [liveCheckProgress, setLiveCheckProgress] =
    useState<CheckProgressSnapshot | null>(null);
  const [ownCheckSessions, setOwnCheckSessions] = useState<
    CheckSessionRecord[]
  >([]);
  const [invitedCheckSessionsByChannel, setInvitedCheckSessionsByChannel] =
    useState<Record<string, CheckSessionRecord[]>>({});
  const sharedEditTimerRef = useRef<number | null>(null);
  const lastSharedChannelSigRef = useRef<string>('');
  const lastLocalProgressPushMsRef = useRef<number>(0);
  const lastAppliedProgressKeyRef = useRef<string>('');
  const autoProgressStepCountRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  isPlayingRef.current = isPlaying;

  // Derive valid non-empty products for QR runner, print grid, and Excel export
  const validItems = useMemo(() => gridRowsToProducts(gridRows), [gridRows]);

  const rowIdToValidIndex = useMemo(() => {
    const map = new Map<string, number>();
    validItems.forEach((item, idx) => {
      map.set(item.id, idx);
    });
    return map;
  }, [validItems]);

  // Persist workspace strictly scoped to the active account (Firebase UID, QR session, or Guest)
  useEffect(() => {
    if (!authReady) return;
    if (authUser) {
      if (hydratedUid !== authUser.uid || activeSharedSession) return;
      writeScopedWorkspace(
        `${STORAGE_ACCOUNT_WORKSPACE_PREFIX}${authUser.uid}`,
        {
          syncChannelId,
          apkRepo,
          items: validItems,
          runnerConfig: config,
          autoClickProfile,
          updatedAtMs: Date.now(),
        }
      );
      return;
    }
    if (qrSession) {
      if (qrHydratedChannel !== qrSession.channelId) return;
      writeScopedWorkspace(
        `${STORAGE_QR_WORKSPACE_PREFIX}${qrSession.channelId}`,
        {
          syncChannelId: qrSession.channelId,
          apkRepo,
          items: validItems,
          runnerConfig: config,
          autoClickProfile,
          updatedAtMs: Date.now(),
        }
      );
      return;
    }
    // Guest mode only: persist to guest localStorage keys
    try {
      localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(validItems));
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
      localStorage.setItem(
        STORAGE_AUTOCLICK_KEY,
        JSON.stringify(autoClickProfile)
      );
      localStorage.setItem(STORAGE_CHANNEL_KEY, syncChannelId);
      localStorage.setItem(STORAGE_APK_REPO_KEY, apkRepo);
    } catch {
      // Ignore storage quota errors
    }
  }, [
    authReady,
    authUser,
    hydratedUid,
    activeSharedSession,
    qrSession,
    qrHydratedChannel,
    validItems,
    config,
    autoClickProfile,
    syncChannelId,
    apkRepo,
  ]);

  const safeIndex =
    validItems.length > 0 ? Math.min(activeIndex, validItems.length - 1) : 0;
  const activeItem = validItems.length > 0 ? validItems[safeIndex] : null;

  const activeItemTotalTicks = activeItem
    ? getTotalTicksForItem(
        activeItem.quantity,
        config.repeatByQuantity,
        config.qtyStep
      )
    : 1;
  const safeTickIndex = Math.min(
    tickIndex,
    Math.max(0, activeItemTotalTicks - 1)
  );

  const currentUnit = activeItem
    ? config.repeatByQuantity
      ? Math.min(activeItem.quantity, (safeTickIndex + 1) * config.qtyStep)
      : Math.max(1, activeItem.quantity)
    : 1;

  const qrPayload = useMemo(() => {
    if (!activeItem) return '';
    return buildQrPayload(
      activeItem,
      config.formatMode,
      config.delimiter,
      currentUnit
    );
  }, [activeItem, config.formatMode, config.delimiter, currentUnit]);

  const { overallStepCurrent, overallStepTotal } = useMemo(() => {
    if (validItems.length === 0) {
      return { overallStepCurrent: 0, overallStepTotal: 0 };
    }
    const stride = Math.max(1, config.rowStep);
    const startOffset = safeIndex % stride;
    let total = 0;
    let current = 0;

    for (let i = startOffset; i < validItems.length; i += stride) {
      const ticks = getTotalTicksForItem(
        validItems[i].quantity,
        config.repeatByQuantity,
        config.qtyStep
      );
      if (i < safeIndex) {
        current += ticks;
      } else if (i === safeIndex) {
        current += safeTickIndex + 1;
      }
      total += ticks;
    }

    return { overallStepCurrent: current, overallStepTotal: total };
  }, [
    validItems,
    safeIndex,
    safeTickIndex,
    config.rowStep,
    config.repeatByQuantity,
    config.qtyStep,
  ]);

  const workspaceSignature = useMemo(
    () =>
      buildWorkspaceSignature({
        syncChannelId,
        apkRepo,
        items: validItems,
        runnerConfig: config,
        autoClickProfile,
      }),
    [syncChannelId, apkRepo, validItems, config, autoClickProfile]
  );

  const releaseSignature = useMemo(
    () =>
      `${detectedRelease?.versionName ?? ''}|${detectedRelease?.downloadUrl ?? ''}`,
    [detectedRelease]
  );

  const latestStateRef = useRef({
    validItems,
    config,
    autoClickProfile,
    syncChannelId,
    ownerSecret,
    apkRepo,
    overallStepTotal,
    detectedRelease,
    workspaceSignature,
    releaseSignature,
  });
  latestStateRef.current = {
    validItems,
    config,
    autoClickProfile,
    syncChannelId,
    ownerSecret,
    apkRepo,
    overallStepTotal,
    detectedRelease,
    workspaceSignature,
    releaseSignature,
  };

  const pushWorkspaceToFirebase = useCallback(
    async (
      uid: string,
      targetChannelId: string,
      overrideData?: {
        items?: ProductItem[];
        runnerConfig?: RunnerConfig;
        autoClickProfile?: AutoClickProfile;
        apkRepo?: string;
      }
    ): Promise<boolean> => {
      if (
        activeSyncUidRef.current !== uid ||
        !auth.currentUser ||
        auth.currentUser.uid !== uid
      ) {
        return false;
      }

      const cur = latestStateRef.current;
      const itemsToSave = overrideData?.items ?? cur.validItems;
      const configToSave = overrideData?.runnerConfig ?? cur.config;
      const profileToSave =
        overrideData?.autoClickProfile ?? cur.autoClickProfile;
      const repoToSave = overrideData?.apkRepo ?? cur.apkRepo;
      const releaseToSave = cur.detectedRelease;

      const computeStepTotal = (
        itemsList: ProductItem[],
        cfg: RunnerConfig
      ): number => {
        if (itemsList.length === 0) return 1;
        const stride = Math.max(1, cfg.rowStep);
        let total = 0;
        for (let i = 0; i < itemsList.length; i += stride) {
          total += getTotalTicksForItem(
            itemsList[i].quantity,
            cfg.repeatByQuantity,
            cfg.qtyStep
          );
        }
        return Math.max(1, total);
      };

      const effectiveIntervalMs = profileToSave.syncWithQr
        ? configToSave.intervalMs
        : Math.max(200, profileToSave.customIntervalMs);
      const effectiveTotalClicks = profileToSave.syncWithQr
        ? computeStepTotal(itemsToSave, configToSave)
        : Math.max(1, profileToSave.customTotalClicks);

      setCloudSyncStatus('syncing');
      setCloudSyncError(null);

      const writePair = async (channelToWrite: string) => {
        if (
          activeSyncUidRef.current !== uid ||
          !auth.currentUser ||
          auth.currentUser.uid !== uid
        ) {
          return;
        }
        const secretToSave = isValidOwnerSecretFormat(
          latestStateRef.current.ownerSecret
        )
          ? latestStateRef.current.ownerSecret
          : generateOwnerSecret();
        if (secretToSave !== latestStateRef.current.ownerSecret) {
          setOwnerSecret(secretToSave);
        }
        await saveUserWorkspace(uid, {
          syncChannelId: channelToWrite,
          apkRepo: repoToSave,
          ownerSecret: secretToSave,
          items: itemsToSave,
          runnerConfig: configToSave,
          autoClickProfile: profileToSave,
        });
        if (
          activeSyncUidRef.current !== uid ||
          !auth.currentUser ||
          auth.currentUser.uid !== uid
        ) {
          return;
        }
        await publishSyncChannel(uid, channelToWrite, {
          intervalMs: effectiveIntervalMs,
          totalClicks: effectiveTotalClicks,
          startDelayMs: profileToSave.startDelayMs,
          offsetAfterQrMs: profileToSave.offsetAfterQrMs,
          randomJitterPx: profileToSave.randomJitterPx,
          screenWidth: profileToSave.screenWidth,
          screenHeight: profileToSave.screenHeight,
          productCount: itemsToSave.length,
          rowStep: configToSave.rowStep,
          qtyStep: configToSave.qtyStep,
          repeatByQuantity: configToSave.repeatByQuantity,
          points: profileToSave.points,
          apkRepo: repoToSave,
          apkVersionName: releaseToSave?.versionName ?? '',
          apkVersionCode: 0,
          apkDownloadUrl: releaseToSave?.downloadUrl ?? '',
          items: itemsToSave,
          runnerConfig: configToSave,
          autoClickProfile: profileToSave,
        });
      };

      let succeeded = false;
      const runPush = (async () => {
        try {
          let finalChannel = targetChannelId;
          try {
            await writePair(finalChannel);
          } catch (firstErr) {
            if (
              firstErr instanceof Error &&
              firstErr.message === CHANNEL_OWNER_MISMATCH_CODE
            ) {
              // Allocate a clean channel owned by this account so sync never collides across accounts
              finalChannel = generateSyncChannelId();
              if (activeSyncUidRef.current === uid) {
                setSyncChannelId(finalChannel);
              }
              await writePair(finalChannel);
            } else {
              throw firstErr;
            }
          }

          if (
            activeSyncUidRef.current !== uid ||
            !auth.currentUser ||
            auth.currentUser.uid !== uid
          ) {
            return;
          }
          const savedSig = buildWorkspaceSignature({
            syncChannelId: finalChannel,
            apkRepo: repoToSave,
            items: itemsToSave,
            runnerConfig: configToSave,
            autoClickProfile: profileToSave,
          });
          lastSyncedSignatureRef.current = savedSig;
          lastPublishedReleaseRef.current = `${releaseToSave?.versionName ?? ''}|${releaseToSave?.downloadUrl ?? ''}`;
          writeScopedWorkspace(`${STORAGE_ACCOUNT_WORKSPACE_PREFIX}${uid}`, {
            syncChannelId: finalChannel,
            apkRepo: repoToSave,
            items: itemsToSave,
            runnerConfig: configToSave,
            autoClickProfile: profileToSave,
            updatedAtMs: Date.now(),
          });
          setLastSyncedAt(Date.now());
          setCloudSyncStatus('synced');
          succeeded = true;
        } catch (err) {
          if (
            activeSyncUidRef.current !== uid ||
            !auth.currentUser ||
            auth.currentUser.uid !== uid
          ) {
            return;
          }
          setCloudSyncStatus('error');
          setCloudSyncError(
            err instanceof Error ? err.message : 'Không thể đồng bộ lên Firebase.'
          );
        }
      })();

      inFlightWorkspacePushRef.current = runPush;
      try {
        await runPush;
      } finally {
        if (inFlightWorkspacePushRef.current === runPush) {
          inFlightWorkspacePushRef.current = null;
        }
      }
      return succeeded;
    },
    []
  );

  const pushQrSessionToFirebase = useCallback(
    async (channelId: string, sessionId: string): Promise<void> => {
      if (activeQrChannelRef.current !== channelId) return;

      const cur = latestStateRef.current;
      const itemsToSave = cur.validItems;
      const configToSave = cur.config;
      const profileToSave = cur.autoClickProfile;
      const repoToSave = cur.apkRepo;

      const stride = Math.max(1, configToSave.rowStep);
      let stepTotal = 0;
      for (let i = 0; i < itemsToSave.length; i += stride) {
        stepTotal += getTotalTicksForItem(
          itemsToSave[i].quantity,
          configToSave.repeatByQuantity,
          configToSave.qtyStep
        );
      }

      const effectiveIntervalMs = profileToSave.syncWithQr
        ? configToSave.intervalMs
        : Math.max(200, profileToSave.customIntervalMs);
      const effectiveTotalClicks = profileToSave.syncWithQr
        ? Math.max(1, stepTotal)
        : Math.max(1, profileToSave.customTotalClicks);

      setCloudSyncStatus('syncing');
      setCloudSyncError(null);
      try {
        await updateSyncChannelViaQrSession(channelId, sessionId, {
          intervalMs: effectiveIntervalMs,
          totalClicks: effectiveTotalClicks,
          startDelayMs: profileToSave.startDelayMs,
          offsetAfterQrMs: profileToSave.offsetAfterQrMs,
          randomJitterPx: profileToSave.randomJitterPx,
          screenWidth: profileToSave.screenWidth,
          screenHeight: profileToSave.screenHeight,
          productCount: itemsToSave.length,
          rowStep: configToSave.rowStep,
          qtyStep: configToSave.qtyStep,
          repeatByQuantity: configToSave.repeatByQuantity,
          points: profileToSave.points,
          apkRepo: repoToSave,
          items: itemsToSave,
          runnerConfig: configToSave,
          autoClickProfile: profileToSave,
        });
        if (activeQrChannelRef.current !== channelId) return;
        const savedSig = buildWorkspaceSignature({
          syncChannelId: channelId,
          apkRepo: repoToSave,
          items: itemsToSave,
          runnerConfig: configToSave,
          autoClickProfile: profileToSave,
        });
        lastQrSyncedSignatureRef.current = savedSig;
        writeScopedWorkspace(`${STORAGE_QR_WORKSPACE_PREFIX}${channelId}`, {
          syncChannelId: channelId,
          apkRepo: repoToSave,
          items: itemsToSave,
          runnerConfig: configToSave,
          autoClickProfile: profileToSave,
          updatedAtMs: Date.now(),
        });
        setLastSyncedAt(Date.now());
        setCloudSyncStatus('synced');
      } catch (err) {
        if (activeQrChannelRef.current !== channelId) return;
        if (err instanceof Error && err.message === QR_SESSION_INVALID_CODE) {
          setQrSession((prev) =>
            prev && prev.channelId === channelId
              ? { ...prev, sessionId: undefined }
              : prev
          );
          setCloudSyncStatus('synced');
          setCloudSyncError(null);
          setStatusNote(
            'Phiên ghi ngược QR đã hết hiệu lực. Vẫn nhận dữ liệu trực tiếp — hãy đăng xuất QR và quét lại mã QR trên App Mobile nếu muốn lưu thay đổi từ trình duyệt này.'
          );
          return;
        }
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error
            ? err.message
            : 'Không thể lưu thay đổi phiên QR lên Firebase.'
        );
      }
    },
    []
  );

  // Persist QR-linked session locally
  useEffect(() => {
    try {
      if (qrSession) {
        localStorage.setItem(STORAGE_QR_SESSION_KEY, JSON.stringify(qrSession));
      } else {
        localStorage.removeItem(STORAGE_QR_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [qrSession]);

  const applySyncChannelSnapshot = useCallback(
    (
      channelId: string,
      snapshot: SyncChannelSnapshot,
      resetPlayback = false
    ) => {
      const cur = latestStateRef.current;
      const resolvedRepo =
        snapshot.apkRepo && normalizeGithubRepo(snapshot.apkRepo)
          ? normalizeGithubRepo(snapshot.apkRepo)
          : cur.apkRepo || DEFAULT_APK_GITHUB_REPO;

      const resolvedConfig: RunnerConfig = snapshot.runnerConfig
        ? snapshot.runnerConfig
        : {
            ...cur.config,
            intervalMs: snapshot.intervalMs,
            rowStep: snapshot.rowStep,
            qtyStep: snapshot.qtyStep,
            repeatByQuantity: snapshot.repeatByQuantity,
          };

      const resolvedProfile: AutoClickProfile = snapshot.autoClickProfile
        ? snapshot.autoClickProfile
        : {
            ...cur.autoClickProfile,
            customIntervalMs: snapshot.intervalMs,
            customTotalClicks: snapshot.totalClicks,
            startDelayMs: snapshot.startDelayMs,
            offsetAfterQrMs: snapshot.offsetAfterQrMs,
            randomJitterPx: snapshot.randomJitterPx,
            screenWidth: snapshot.screenWidth,
            screenHeight: snapshot.screenHeight,
            points:
              snapshot.points.length > 0
                ? snapshot.points
                : cur.autoClickProfile.points,
          };

      const cachedQr = readScopedWorkspace(
        `${STORAGE_QR_WORKSPACE_PREFIX}${channelId}`
      );
      const resolvedItems: ProductItem[] = snapshot.hasItems
        ? snapshot.items
        : cachedQr
          ? cachedQr.items
          : [];

      const incomingSig = buildWorkspaceSignature({
        syncChannelId: channelId,
        apkRepo: resolvedRepo,
        items: resolvedItems,
        runnerConfig: resolvedConfig,
        autoClickProfile: resolvedProfile,
      });
      lastQrSyncedSignatureRef.current = incomingSig;

      setSyncChannelId(channelId);
      setApkRepo(resolvedRepo);
      if (snapshot.hasItems || cachedQr) {
        setGridRows(
          resolvedItems.length > 0
            ? productsToGridRows(resolvedItems)
            : createBlankGridRows(MIN_SPREADSHEET_ROWS)
        );
      } else {
        // Legacy channel without mirrored items yet: clear sample rows rather than showing fake SP-2026-001 data
        setGridRows(createBlankGridRows(MIN_SPREADSHEET_ROWS));
      }
      setConfig(resolvedConfig);
      setAutoClickProfile(resolvedProfile);
      if (resetPlayback) {
        setIsPlaying(false);
        setActiveIndex(0);
        setTickIndex(0);
        setPreviousGridRows(null);
      }
      writeScopedWorkspace(`${STORAGE_QR_WORKSPACE_PREFIX}${channelId}`, {
        syncChannelId: channelId,
        apkRepo: resolvedRepo,
        items: resolvedItems,
        runnerConfig: resolvedConfig,
        autoClickProfile: resolvedProfile,
        updatedAtMs: snapshot.updatedAtMs ?? Date.now(),
      });
      setQrHydratedChannel(channelId);
      if (snapshot.updatedAtMs) {
        setLastSyncedAt(snapshot.updatedAtMs);
      }
      setCloudSyncStatus('synced');
      setCloudSyncError(null);
    },
    []
  );

  const applyGuestWorkspaceToState = useCallback(() => {
    setIsPlaying(false);
    setActiveIndex(0);
    setTickIndex(0);
    setPreviousGridRows(null);
    setGridRows(loadInitialGridRows());
    setConfig(loadInitialConfig());
    setAutoClickProfile(loadInitialAutoClickProfile());
    setSyncChannelId(loadInitialSyncChannelId());
    setApkRepo(loadInitialApkRepo());
  }, []);

  const applyAccountWorkspaceToState = useCallback(
    (
      uid: string,
      workspace: WorkspaceSnapshot | StoredScopedWorkspace,
      resetPlayback: boolean
    ) => {
      const resolvedRepo =
        workspace.apkRepo && normalizeGithubRepo(workspace.apkRepo)
          ? normalizeGithubRepo(workspace.apkRepo)
          : DEFAULT_APK_GITHUB_REPO;
      const sig = buildWorkspaceSignature({
        syncChannelId: workspace.syncChannelId,
        apkRepo: resolvedRepo,
        items: workspace.items,
        runnerConfig: workspace.runnerConfig,
        autoClickProfile: workspace.autoClickProfile,
      });
      const resolvedOwnerSecret =
        workspace.ownerSecret && isValidOwnerSecretFormat(workspace.ownerSecret)
          ? workspace.ownerSecret
          : isValidOwnerSecretFormat(latestStateRef.current.ownerSecret)
            ? latestStateRef.current.ownerSecret
            : generateOwnerSecret();
      lastSyncedSignatureRef.current = sig;
      setSyncChannelId(workspace.syncChannelId);
      setOwnerSecret(resolvedOwnerSecret);
      setApkRepo(resolvedRepo);
      setGridRows(
        workspace.items.length > 0
          ? productsToGridRows(workspace.items)
          : createBlankGridRows(MIN_SPREADSHEET_ROWS)
      );
      setConfig(workspace.runnerConfig);
      setAutoClickProfile(workspace.autoClickProfile);
      if (resetPlayback) {
        setIsPlaying(false);
        setActiveIndex(0);
        setTickIndex(0);
        setPreviousGridRows(null);
      }
      writeScopedWorkspace(`${STORAGE_ACCOUNT_WORKSPACE_PREFIX}${uid}`, {
        syncChannelId: workspace.syncChannelId,
        apkRepo: resolvedRepo,
        ownerSecret: resolvedOwnerSecret,
        items: workspace.items,
        runnerConfig: workspace.runnerConfig,
        autoClickProfile: workspace.autoClickProfile,
        updatedAtMs: workspace.updatedAtMs ?? Date.now(),
      });
    },
    []
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (qrSyncTimerRef.current !== null) {
        window.clearTimeout(qrSyncTimerRef.current);
        qrSyncTimerRef.current = null;
      }
      const prevUid = activeSyncUidRef.current;
      activeSyncUidRef.current = user ? user.uid : null;
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        activeQrChannelRef.current = null;
        setQrHydratedChannel(null);
        if (prevUid !== user.uid) {
          setHydratedUid(null);
          lastSyncedSignatureRef.current = '';
          lastPublishedReleaseRef.current = '';
          setLastSyncedAt(null);
          // Always clear previous/guest state immediately on any sign-in or account switch
          // so stale or guest items can NEVER bleed into the newly signed-in account.
          setActiveSharedSession(null);
          setOwnedMembers([]);
          setSharedSessions([]);
          setLiveCheckProgress(null);
          setIsPlaying(false);
          setActiveIndex(0);
          setTickIndex(0);
          setPreviousGridRows(null);
          setGridRows(createBlankGridRows(MIN_SPREADSHEET_ROWS));
          setConfig(DEFAULT_CONFIG);
          setAutoClickProfile(DEFAULT_AUTOCLICK_PROFILE);
          setApkRepo(DEFAULT_APK_GITHUB_REPO);
        }
        setQrSession(null);
      } else {
        setHydratedUid(null);
        setActiveSharedSession(null);
        setOwnedMembers([]);
        setSharedSessions([]);
        setLiveCheckProgress(null);
        setCloudSyncStatus('idle');
        setCloudSyncError(null);
        setLastSyncedAt(null);
        lastSyncedSignatureRef.current = '';
        lastPublishedReleaseRef.current = '';
        if (prevUid !== null) {
          applyGuestWorkspaceToState();
        }
      }
    });
    return () => unsub();
  }, [applyGuestWorkspaceToState]);

  // Live subscription when signed in via Mobile QR (without Google/Email session)
  useEffect(() => {
    if (!authReady || authUser || !qrSession) {
      if (!qrSession) {
        activeQrChannelRef.current = null;
        setQrHydratedChannel(null);
      }
      return;
    }

    const channelId = qrSession.channelId;
    activeQrChannelRef.current = channelId;
    let cancelled = false;
    let unsub: (() => void) | null = null;

    setCloudSyncStatus('syncing');
    setCloudSyncError(null);

    void (async () => {
      try {
        const fresh = await fetchSyncChannelOnce(channelId);
        if (cancelled || activeQrChannelRef.current !== channelId) return;
        if (fresh) {
          applySyncChannelSnapshot(channelId, fresh, true);
          if (!fresh.hasItems) {
            setStatusNote(
              'Kênh tài khoản chưa có bản sao bảng sản phẩm mới nhất. Hãy mở tab Web đã đăng nhập Google/Email (hoặc bấm Đồng bộ ngay) để đồng bộ bảng mã qua QR.'
            );
          }
        }
      } catch (err) {
        if (cancelled || activeQrChannelRef.current !== channelId) return;
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error
            ? err.message
            : 'Không thể tải dữ liệu kênh đồng bộ QR.'
        );
      }

      if (cancelled || activeQrChannelRef.current !== channelId) return;

      unsub = subscribeSyncChannel(
        channelId,
        (snapshot) => {
          if (cancelled || activeQrChannelRef.current !== channelId) return;
          if (!snapshot) return;
          if (qrSyncTimerRef.current !== null) return;
          const resolvedRepo =
            snapshot.apkRepo && normalizeGithubRepo(snapshot.apkRepo)
              ? normalizeGithubRepo(snapshot.apkRepo)
              : latestStateRef.current.apkRepo || DEFAULT_APK_GITHUB_REPO;
          const incomingSig = buildWorkspaceSignature({
            syncChannelId: channelId,
            apkRepo: resolvedRepo,
            items: snapshot.hasItems
              ? snapshot.items
              : latestStateRef.current.validItems,
            runnerConfig: snapshot.runnerConfig ?? latestStateRef.current.config,
            autoClickProfile:
              snapshot.autoClickProfile ??
              latestStateRef.current.autoClickProfile,
          });
          if (incomingSig !== lastQrSyncedSignatureRef.current) {
            applySyncChannelSnapshot(channelId, snapshot, false);
          } else {
            if (snapshot.updatedAtMs) {
              setLastSyncedAt(snapshot.updatedAtMs);
            }
            setCloudSyncStatus('synced');
          }
        },
        (err) => {
          if (cancelled || activeQrChannelRef.current !== channelId) return;
          setCloudSyncStatus('error');
          setCloudSyncError(err.message);
        }
      );
    })();

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [authReady, authUser, qrSession, applySyncChannelSnapshot]);

  // Auto-debounced two-way sync back to Firebase when editing inside an approved Mobile-QR Web session
  useEffect(() => {
    if (!authReady || authUser || !qrSession?.sessionId) return;
    if (qrHydratedChannel !== qrSession.channelId) return;
    if (workspaceSignature === lastQrSyncedSignatureRef.current) return;

    if (qrSyncTimerRef.current !== null) {
      window.clearTimeout(qrSyncTimerRef.current);
    }

    const channelId = qrSession.channelId;
    const sessionId = qrSession.sessionId;

    qrSyncTimerRef.current = window.setTimeout(() => {
      qrSyncTimerRef.current = null;
      void pushQrSessionToFirebase(channelId, sessionId);
    }, 650);

    return () => {
      if (qrSyncTimerRef.current !== null) {
        window.clearTimeout(qrSyncTimerRef.current);
        qrSyncTimerRef.current = null;
      }
    };
  }, [
    authReady,
    authUser,
    qrSession,
    qrHydratedChannel,
    workspaceSignature,
    pushQrSessionToFirebase,
  ]);

  // Authoritative per-account hydration + real-time Firestore workspace subscription
  useEffect(() => {
    if (!authReady || !authUser) return;

    const uid = authUser.uid;
    let cancelled = false;
    let unsubWorkspace: (() => void) | null = null;
    let unsubChannel: (() => void) | null = null;
    let watchedChannelId = '';

    setCloudSyncStatus('syncing');
    setCloudSyncError(null);

    // Instant local preview for THIS exact account if previously cached on this browser
    const localAccountCache = readScopedWorkspace(
      `${STORAGE_ACCOUNT_WORKSPACE_PREFIX}${uid}`
    );
    if (localAccountCache) {
      applyAccountWorkspaceToState(uid, localAccountCache, true);
    }

    const attachChannelListener = (channelIdToWatch: string) => {
      if (!channelIdToWatch || watchedChannelId === channelIdToWatch) return;
      if (unsubChannel) {
        unsubChannel();
        unsubChannel = null;
      }
      watchedChannelId = channelIdToWatch;
      unsubChannel = subscribeSyncChannel(
        channelIdToWatch,
        (channelSnap) => {
          if (cancelled || activeSyncUidRef.current !== uid) return;
          if (!channelSnap || !channelSnap.hasItems || !channelSnap.lastQrSessionId) {
            return;
          }
          if (syncTimerRef.current !== null) return;

          const resolvedRepo =
            channelSnap.apkRepo && normalizeGithubRepo(channelSnap.apkRepo)
              ? normalizeGithubRepo(channelSnap.apkRepo)
              : latestStateRef.current.apkRepo || DEFAULT_APK_GITHUB_REPO;
          const nextConfig =
            channelSnap.runnerConfig ?? latestStateRef.current.config;
          const nextProfile =
            channelSnap.autoClickProfile ??
            latestStateRef.current.autoClickProfile;

          const incomingSig = buildWorkspaceSignature({
            syncChannelId: channelIdToWatch,
            apkRepo: resolvedRepo,
            items: channelSnap.items,
            runnerConfig: nextConfig,
            autoClickProfile: nextProfile,
          });
          if (incomingSig !== lastSyncedSignatureRef.current) {
            applyAccountWorkspaceToState(
              uid,
              {
                syncChannelId: channelIdToWatch,
                apkRepo: resolvedRepo,
                items: channelSnap.items,
                runnerConfig: nextConfig,
                autoClickProfile: nextProfile,
                updatedAtMs: channelSnap.updatedAtMs,
              },
              false
            );
            // Mirror Mobile-QR edits back into private /workspaces/{uid}
            void saveUserWorkspace(uid, {
              syncChannelId: channelIdToWatch,
              apkRepo: resolvedRepo,
              items: channelSnap.items,
              runnerConfig: nextConfig,
              autoClickProfile: nextProfile,
            }).catch(() => {
              // Ignore transient mirror error; next edit will resync
            });
          }
          if (channelSnap.updatedAtMs) {
            setLastSyncedAt(channelSnap.updatedAtMs);
          }
          setCloudSyncStatus('synced');
        },
        () => {
          // Non-fatal channel listener error
        }
      );
    };

    void (async () => {
      try {
        const remote = await fetchUserWorkspaceAuthoritative(uid);
        if (cancelled || activeSyncUidRef.current !== uid) return;

        if (remote) {
          let effectiveWorkspace: WorkspaceSnapshot = remote;
          let needsChannelBackfill = false;
          let needsWorkspaceBackfill = false;

          try {
            const channelSnap = await fetchSyncChannelOnce(remote.syncChannelId);
            if (cancelled || activeSyncUidRef.current !== uid) return;
            if (!channelSnap || !channelSnap.hasItems) {
              // Legacy channel doc missing mirrored items/runnerConfig: backfill immediately
              needsChannelBackfill = true;
            } else if (
              channelSnap.lastQrSessionId &&
              (channelSnap.updatedAtMs ?? 0) > (remote.updatedAtMs ?? 0)
            ) {
              // Mobile-QR Web session edited more recently than /workspaces/{uid}
              effectiveWorkspace = {
                ...remote,
                items: channelSnap.items,
                runnerConfig: channelSnap.runnerConfig ?? remote.runnerConfig,
                autoClickProfile:
                  channelSnap.autoClickProfile ?? remote.autoClickProfile,
                updatedAtMs: channelSnap.updatedAtMs ?? remote.updatedAtMs,
              };
              needsWorkspaceBackfill = true;
            }
          } catch {
            // Non-fatal channel pre-check error
          }

          if (!effectiveWorkspace.ownerSecret) {
            effectiveWorkspace = {
              ...effectiveWorkspace,
              ownerSecret: generateOwnerSecret(),
            };
            needsWorkspaceBackfill = true;
          }

          applyAccountWorkspaceToState(uid, effectiveWorkspace, true);
          if (effectiveWorkspace.updatedAtMs) {
            setLastSyncedAt(effectiveWorkspace.updatedAtMs);
          }
          setCloudSyncStatus('synced');
          setHydratedUid(uid);

          if (needsChannelBackfill || needsWorkspaceBackfill) {
            void pushWorkspaceToFirebase(uid, effectiveWorkspace.syncChannelId, {
              items: effectiveWorkspace.items,
              runnerConfig: effectiveWorkspace.runnerConfig,
              autoClickProfile: effectiveWorkspace.autoClickProfile,
              apkRepo: effectiveWorkspace.apkRepo,
            });
          }

          attachChannelListener(effectiveWorkspace.syncChannelId);
        } else {
          // Brand-new account (confirmed on server): ALWAYS start with a fresh empty workspace
          // (never copy guest/sample or previous-account items from browser state!)
          const freshChannelId = generateSyncChannelId();
          const initialItems = localAccountCache ? localAccountCache.items : [];
          const initialConfig = localAccountCache
            ? localAccountCache.runnerConfig
            : DEFAULT_CONFIG;
          const initialProfile = localAccountCache
            ? localAccountCache.autoClickProfile
            : DEFAULT_AUTOCLICK_PROFILE;
          const initialRepo = localAccountCache
            ? localAccountCache.apkRepo
            : DEFAULT_APK_GITHUB_REPO;

          applyAccountWorkspaceToState(
            uid,
            {
              syncChannelId: freshChannelId,
              apkRepo: initialRepo,
              items: initialItems,
              runnerConfig: initialConfig,
              autoClickProfile: initialProfile,
              updatedAtMs: Date.now(),
            },
            true
          );
          setHydratedUid(uid);
          await pushWorkspaceToFirebase(uid, freshChannelId, {
            items: initialItems,
            runnerConfig: initialConfig,
            autoClickProfile: initialProfile,
            apkRepo: initialRepo,
          });
          attachChannelListener(freshChannelId);
        }

        if (cancelled || activeSyncUidRef.current !== uid) return;

        // Attach live listener AFTER authoritative hydration so cache misses can never wipe server data
        unsubWorkspace = subscribeUserWorkspace(
          uid,
          (liveRemote, fromCache) => {
            if (cancelled || activeSyncUidRef.current !== uid) return;
            if (!liveRemote) {
              if (fromCache) return;
              return;
            }
            if (syncTimerRef.current !== null) return;

            attachChannelListener(liveRemote.syncChannelId);

            const resolvedRepo =
              liveRemote.apkRepo && normalizeGithubRepo(liveRemote.apkRepo)
                ? normalizeGithubRepo(liveRemote.apkRepo)
                : DEFAULT_APK_GITHUB_REPO;
            const liveSig = buildWorkspaceSignature({
              syncChannelId: liveRemote.syncChannelId,
              apkRepo: resolvedRepo,
              items: liveRemote.items,
              runnerConfig: liveRemote.runnerConfig,
              autoClickProfile: liveRemote.autoClickProfile,
            });
            if (liveSig !== lastSyncedSignatureRef.current) {
              applyAccountWorkspaceToState(uid, liveRemote, false);
            }
            if (liveRemote.updatedAtMs) {
              setLastSyncedAt(liveRemote.updatedAtMs);
            }
            setCloudSyncStatus('synced');
          },
          (err) => {
            if (cancelled || activeSyncUidRef.current !== uid) return;
            setCloudSyncStatus('error');
            setCloudSyncError(err.message);
          }
        );
      } catch (err) {
        if (cancelled || activeSyncUidRef.current !== uid) return;
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error
            ? err.message
            : 'Không thể tải dữ liệu tài khoản từ Firebase.'
        );
      }
    })();

    return () => {
      cancelled = true;
      if (unsubWorkspace) unsubWorkspace();
      if (unsubChannel) unsubChannel();
    };
  }, [
    authReady,
    authUser,
    applyAccountWorkspaceToState,
    pushWorkspaceToFirebase,
  ]);

  // Auto-debounced cloud sync when local spreadsheet, QR config, Auto Click profile, or APK release changes
  useEffect(() => {
    if (
      !authReady ||
      !authUser ||
      hydratedUid !== authUser.uid ||
      activeSharedSession
    ) {
      return;
    }
    const dataDirty = workspaceSignature !== lastSyncedSignatureRef.current;
    const releaseDirty =
      Boolean(detectedRelease) &&
      releaseSignature !== lastPublishedReleaseRef.current;
    if (!dataDirty && !releaseDirty) return;

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    const uid = authUser.uid;
    const channel = syncChannelId;

    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void pushWorkspaceToFirebase(uid, channel);
    }, 650);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [
    authReady,
    authUser,
    hydratedUid,
    activeSharedSession,
    syncChannelId,
    workspaceSignature,
    releaseSignature,
    detectedRelease,
    pushWorkspaceToFirebase,
  ]);

  // Subscribe to owned session members + shared sessions invited to this account
  useEffect(() => {
    if (!authReady || !authUser) {
      setOwnedMembers([]);
      setSharedSessions([]);
      return;
    }
    const unsubOwned = subscribeOwnedSessionMembers(
      authUser.uid,
      syncChannelId,
      (members) => setOwnedMembers(members),
      () => {
        // Non-fatal member roster listener error
      }
    );
    const unsubShared =
      authUser.email && authUser.emailVerified
        ? subscribeSharedSessionsForEmail(
            authUser.email,
            (sessions) => {
              setSharedSessions(sessions);
              setActiveSharedSession((prev) => {
                if (!prev) return null;
                const stillMember = sessions.find((s) => s.id === prev.id);
                if (!stillMember) {
                  try {
                    localStorage.removeItem(
                      `${STORAGE_ACTIVE_SHARED_PREFIX}${authUser.uid}`
                    );
                  } catch {
                    // Ignore storage errors
                  }
                  const ownCache = readScopedWorkspace(
                    `${STORAGE_ACCOUNT_WORKSPACE_PREFIX}${authUser.uid}`
                  );
                  if (ownCache) {
                    applyAccountWorkspaceToState(authUser.uid, ownCache, false);
                  }
                  setStatusNote(
                    'Bạn đã bị gỡ khỏi phiên kiểm chung và đã quay về phiên cá nhân.'
                  );
                  return null;
                }
                return stillMember;
              });
            },
            () => {
              // Non-fatal shared sessions listener error
            }
          )
        : () => {};

    return () => {
      unsubOwned();
      unsubShared();
    };
  }, [authReady, authUser, syncChannelId, applyAccountWorkspaceToState]);

  // Live subscription to shared session SyncChannel when member joins a teammate's session
  useEffect(() => {
    if (!authReady || !authUser || !activeSharedSession) return;
    const sharedChannelId = activeSharedSession.channelId;
    let cancelled = false;
    setCloudSyncStatus('syncing');

    const applySharedSnapshot = (
      snap: SyncChannelSnapshot,
      resetPlayback: boolean
    ) => {
      const cur = latestStateRef.current;
      const nextConfig = snap.runnerConfig ?? {
        ...cur.config,
        intervalMs: snap.intervalMs,
        rowStep: snap.rowStep,
        qtyStep: snap.qtyStep,
        repeatByQuantity: snap.repeatByQuantity,
      };
      const nextProfile = snap.autoClickProfile ?? {
        ...cur.autoClickProfile,
        customIntervalMs: snap.intervalMs,
        customTotalClicks: snap.totalClicks,
        startDelayMs: snap.startDelayMs,
        offsetAfterQrMs: snap.offsetAfterQrMs,
        randomJitterPx: snap.randomJitterPx,
        screenWidth: snap.screenWidth,
        screenHeight: snap.screenHeight,
        points:
          snap.points.length > 0 ? snap.points : cur.autoClickProfile.points,
      };
      const nextItems = snap.hasItems ? snap.items : [];
      lastSharedChannelSigRef.current = buildWorkspaceSignature({
        syncChannelId: sharedChannelId,
        apkRepo: cur.apkRepo,
        items: nextItems,
        runnerConfig: nextConfig,
        autoClickProfile: nextProfile,
      });
      setGridRows(
        nextItems.length > 0
          ? productsToGridRows(nextItems)
          : createBlankGridRows(MIN_SPREADSHEET_ROWS)
      );
      setConfig(nextConfig);
      setAutoClickProfile(nextProfile);
      if (resetPlayback) {
        setIsPlaying(false);
        setActiveIndex(0);
        setTickIndex(0);
      }
      if (snap.updatedAtMs) {
        setLastSyncedAt(snap.updatedAtMs);
      }
      setCloudSyncStatus('synced');
      setCloudSyncError(null);
    };

    void fetchSyncChannelOnce(sharedChannelId)
      .then((fresh) => {
        if (!cancelled && fresh) {
          applySharedSnapshot(fresh, true);
        }
      })
      .catch(() => {
        // Handled by realtime listener
      });

    const unsub = subscribeSyncChannel(
      sharedChannelId,
      (snap) => {
        if (cancelled || !snap) return;
        if (sharedEditTimerRef.current !== null) return;
        const cur = latestStateRef.current;
        const nextConfig = snap.runnerConfig ?? cur.config;
        const nextProfile = snap.autoClickProfile ?? cur.autoClickProfile;
        const nextItems = snap.hasItems ? snap.items : cur.validItems;
        const sig = buildWorkspaceSignature({
          syncChannelId: sharedChannelId,
          apkRepo: cur.apkRepo,
          items: nextItems,
          runnerConfig: nextConfig,
          autoClickProfile: nextProfile,
        });
        if (sig !== lastSharedChannelSigRef.current) {
          applySharedSnapshot(snap, false);
        } else {
          if (snap.updatedAtMs) setLastSyncedAt(snap.updatedAtMs);
          setCloudSyncStatus('synced');
        }
      },
      (err) => {
        if (cancelled) return;
        setCloudSyncStatus('error');
        setCloudSyncError(err.message);
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, authUser, activeSharedSession]);

  // Auto-save edits when an active 'editor' member updates the shared session table/config
  useEffect(() => {
    if (
      !authReady ||
      !authUser ||
      !activeSharedSession ||
      activeSharedSession.role !== 'editor' ||
      activeSharedSession.status !== 'active'
    ) {
      return;
    }
    const sharedSig = buildWorkspaceSignature({
      syncChannelId: activeSharedSession.channelId,
      apkRepo,
      items: validItems,
      runnerConfig: config,
      autoClickProfile,
    });
    if (sharedSig === lastSharedChannelSigRef.current) return;

    if (sharedEditTimerRef.current !== null) {
      window.clearTimeout(sharedEditTimerRef.current);
    }

    const channelId = activeSharedSession.channelId;
    const membershipId = activeSharedSession.id;

    sharedEditTimerRef.current = window.setTimeout(() => {
      sharedEditTimerRef.current = null;
      const cur = latestStateRef.current;
      const effectiveIntervalMs = cur.autoClickProfile.syncWithQr
        ? cur.config.intervalMs
        : Math.max(200, cur.autoClickProfile.customIntervalMs);
      const effectiveTotalClicks = cur.autoClickProfile.syncWithQr
        ? Math.max(1, cur.overallStepTotal)
        : Math.max(1, cur.autoClickProfile.customTotalClicks);

      setCloudSyncStatus('syncing');
      void updateSyncChannelAsEditor(channelId, membershipId, {
        intervalMs: effectiveIntervalMs,
        totalClicks: effectiveTotalClicks,
        startDelayMs: cur.autoClickProfile.startDelayMs,
        offsetAfterQrMs: cur.autoClickProfile.offsetAfterQrMs,
        randomJitterPx: cur.autoClickProfile.randomJitterPx,
        screenWidth: cur.autoClickProfile.screenWidth,
        screenHeight: cur.autoClickProfile.screenHeight,
        productCount: cur.validItems.length,
        rowStep: cur.config.rowStep,
        qtyStep: cur.config.qtyStep,
        repeatByQuantity: cur.config.repeatByQuantity,
        points: cur.autoClickProfile.points,
        items: cur.validItems,
        runnerConfig: cur.config,
        autoClickProfile: cur.autoClickProfile,
      })
        .then(() => {
          lastSharedChannelSigRef.current = buildWorkspaceSignature({
            syncChannelId: channelId,
            apkRepo: cur.apkRepo,
            items: cur.validItems,
            runnerConfig: cur.config,
            autoClickProfile: cur.autoClickProfile,
          });
          setLastSyncedAt(Date.now());
          setCloudSyncStatus('synced');
        })
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudSyncError(
            err instanceof Error
              ? err.message
              : 'Không thể lưu thay đổi lên phiên kiểm chung.'
          );
        });
    }, 700);

    return () => {
      if (sharedEditTimerRef.current !== null) {
        window.clearTimeout(sharedEditTimerRef.current);
        sharedEditTimerRef.current = null;
      }
    };
  }, [
    authReady,
    authUser,
    activeSharedSession,
    apkRepo,
    validItems,
    config,
    autoClickProfile,
  ]);

  // Silent background auto-push: whenever a newer Android APK template version exists
  // and GitHub is connected, push automatically to GitHub without manual UI interaction.
  useEffect(() => {
    if (!authReady || !apkRepo) return;
    const timer = window.setTimeout(() => {
      const cur = latestStateRef.current;
      const effectiveInterval = cur.autoClickProfile.syncWithQr
        ? cur.config.intervalMs
        : Math.max(200, cur.autoClickProfile.customIntervalMs);
      const effectiveTotal = cur.autoClickProfile.syncWithQr
        ? Math.max(1, cur.overallStepTotal)
        : Math.max(1, cur.autoClickProfile.customTotalClicks);
      const channelForBuild =
        authUser || qrSession ? cur.syncChannelId : '';

      void tryAutoPushLatestApk({
        repo: cur.apkRepo,
        profile: cur.autoClickProfile,
        effectiveIntervalMs: effectiveInterval,
        effectiveTotalClicks: effectiveTotal,
        syncChannelId: channelForBuild,
      });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [authReady, apkRepo, authUser, qrSession]);

  // Flush pending cloud edits immediately when the tab is hidden so data is preserved even on fast tab close
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'hidden') return;
      const cur = latestStateRef.current;
      if (authUser && hydratedUid === authUser.uid) {
        if (cur.workspaceSignature === lastSyncedSignatureRef.current) return;
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        void pushWorkspaceToFirebase(authUser.uid, cur.syncChannelId);
        return;
      }
      if (
        !authUser &&
        qrSession?.sessionId &&
        qrHydratedChannel === qrSession.channelId
      ) {
        if (cur.workspaceSignature === lastQrSyncedSignatureRef.current) return;
        if (qrSyncTimerRef.current !== null) {
          window.clearTimeout(qrSyncTimerRef.current);
          qrSyncTimerRef.current = null;
        }
        void pushQrSessionToFirebase(qrSession.channelId, qrSession.sessionId);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [
    authUser,
    hydratedUid,
    qrSession,
    qrHydratedChannel,
    pushWorkspaceToFirebase,
    pushQrSessionToFirebase,
  ]);

  const handleSignInGoogle = useCallback(async () => {
    setErrorMessage(null);
    setCloudSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Đăng nhập Google không thành công.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMessage(`Không thể đăng nhập Google: ${msg}`);
      }
    }
  }, []);

  const handleSignInEmailPassword = useCallback(
    async (email: string, password: string) => {
      setErrorMessage(null);
      setCloudSyncError(null);
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    []
  );

  const handleSignUpEmailPassword = useCallback(
    async (email: string, password: string) => {
      setErrorMessage(null);
      setCloudSyncError(null);
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    },
    []
  );

  const handleSignOutGoogle = useCallback(async () => {
    try {
      // Flush any pending or in-flight unsaved edits for the outgoing account BEFORE signing out
      if (authUser && hydratedUid === authUser.uid) {
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
          syncTimerRef.current = null;
        }
        if (inFlightWorkspacePushRef.current) {
          await inFlightWorkspacePushRef.current;
        }
        const cur = latestStateRef.current;
        if (cur.workspaceSignature !== lastSyncedSignatureRef.current) {
          await pushWorkspaceToFirebase(authUser.uid, cur.syncChannelId);
        }
      }
      await signOut(auth);
      setStatusNote(
        'Đã lưu dữ liệu tài khoản và đăng xuất đồng bộ Firebase.'
      );
    } catch {
      // Ignore sign out errors
    }
  }, [authUser, hydratedUid, pushWorkspaceToFirebase]);

  const handleStartWorkspace = useCallback((dontShowAgain: boolean) => {
    if (dontShowAgain) {
      try {
        localStorage.setItem(STORAGE_WELCOME_SEEN_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    }
    setShowWelcome(false);
  }, []);

  const handleQrLoginSuccess = useCallback(
    (session: QrLinkedSession, snapshot: SyncChannelSnapshot) => {
      activeQrChannelRef.current = session.channelId;
      setQrSession(session);
      applySyncChannelSnapshot(session.channelId, snapshot, true);
      try {
        localStorage.setItem(STORAGE_WELCOME_SEEN_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      setShowWelcome(false);
      if (snapshot.hasItems) {
        setStatusNote(
          `Đã đăng nhập bằng mã QR (${session.accountLabel}) và tải đầy đủ ${snapshot.items.length} mã sản phẩm của tài khoản.`
        );
      } else {
        setStatusNote(
          `Đã đăng nhập bằng mã QR (${session.accountLabel}). Nếu bảng sản phẩm chưa hiện đủ, hãy tải lại tab đã đăng nhập Google/Email 1 lần để đồng bộ bảng mã.`
        );
      }
    },
    [applySyncChannelSnapshot]
  );

  const handleSignOutQrSession = useCallback(async () => {
    if (
      qrSession?.sessionId &&
      qrHydratedChannel === qrSession.channelId &&
      latestStateRef.current.workspaceSignature !==
        lastQrSyncedSignatureRef.current
    ) {
      if (qrSyncTimerRef.current !== null) {
        window.clearTimeout(qrSyncTimerRef.current);
        qrSyncTimerRef.current = null;
      }
      await pushQrSessionToFirebase(qrSession.channelId, qrSession.sessionId);
    }
    activeQrChannelRef.current = null;
    setQrHydratedChannel(null);
    setQrSession(null);
    setCloudSyncStatus('idle');
    setCloudSyncError(null);
    applyGuestWorkspaceToState();
    setStatusNote('Đã đăng xuất phiên đăng nhập QR.');
  }, [
    qrSession,
    qrHydratedChannel,
    pushQrSessionToFirebase,
    applyGuestWorkspaceToState,
  ]);

  const handleSyncNow = useCallback(async () => {
    if (authUser && hydratedUid === authUser.uid) {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      await pushWorkspaceToFirebase(authUser.uid, syncChannelId);
      return;
    }
    if (
      !authUser &&
      qrSession?.sessionId &&
      qrHydratedChannel === qrSession.channelId
    ) {
      if (qrSyncTimerRef.current !== null) {
        window.clearTimeout(qrSyncTimerRef.current);
        qrSyncTimerRef.current = null;
      }
      await pushQrSessionToFirebase(qrSession.channelId, qrSession.sessionId);
    }
  }, [
    authUser,
    hydratedUid,
    syncChannelId,
    qrSession,
    qrHydratedChannel,
    pushWorkspaceToFirebase,
    pushQrSessionToFirebase,
  ]);

  const handleJoinSharedSession = useCallback(
    async (membership: SessionMembership) => {
      if (!authUser) return;
      try {
        let activeMembership = membership;
        if (
          membership.status !== 'active' ||
          membership.memberUid !== authUser.uid
        ) {
          const displayName =
            authUser.displayName || authUser.email || 'Thành viên';
          await acceptSessionMembership(
            membership.id,
            authUser.uid,
            displayName
          );
          activeMembership = {
            ...membership,
            memberUid: authUser.uid,
            memberName: displayName,
            status: 'active',
          };
        }
        setActiveSharedSession(activeMembership);
        lastAppliedProgressKeyRef.current = '';
        try {
          localStorage.setItem(
            `${STORAGE_ACTIVE_SHARED_PREFIX}${authUser.uid}`,
            activeMembership.id
          );
        } catch {
          // Ignore storage errors
        }
        setStatusNote(
          `Đã tham gia phiên kiểm chung "${activeMembership.sessionName}" (${activeMembership.ownerName}). Tiến độ dừng/tiếp sẽ đồng bộ trực tiếp.`
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Không thể tham gia phiên kiểm chung.'
        );
      }
    },
    [authUser]
  );

  const handleSwitchToOwnSession = useCallback(() => {
    if (!authUser) return;
    setActiveSharedSession(null);
    lastAppliedProgressKeyRef.current = '';
    try {
      localStorage.removeItem(`${STORAGE_ACTIVE_SHARED_PREFIX}${authUser.uid}`);
    } catch {
      // Ignore storage errors
    }
    const ownCache = readScopedWorkspace(
      `${STORAGE_ACCOUNT_WORKSPACE_PREFIX}${authUser.uid}`
    );
    if (ownCache) {
      applyAccountWorkspaceToState(authUser.uid, ownCache, true);
    } else {
      void fetchUserWorkspaceAuthoritative(authUser.uid).then((remote) => {
        if (remote) {
          applyAccountWorkspaceToState(authUser.uid, remote, true);
        }
      });
    }
    setStatusNote('Đã quay về phiên kiểm cá nhân của bạn.');
  }, [authUser, applyAccountWorkspaceToState]);

  const handleLeaveSharedSession = useCallback(
    async (membership: SessionMembership) => {
      try {
        await removeSessionMember(membership.id);
        if (activeSharedSession?.id === membership.id) {
          handleSwitchToOwnSession();
        }
        setStatusNote(`Đã rời phiên kiểm "${membership.sessionName}".`);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Không thể rời phiên kiểm.'
        );
      }
    },
    [activeSharedSession, handleSwitchToOwnSession]
  );

  const handleRotateSyncChannel = useCallback(async () => {
    const oldChannel = syncChannelId;
    const nextChannel = generateSyncChannelId();
    setSyncChannelId(nextChannel);
    if (authUser && hydratedUid === authUser.uid) {
      const ok = await pushWorkspaceToFirebase(authUser.uid, nextChannel);
      if (ok) {
        try {
          await deleteSyncChannel(oldChannel);
        } catch {
          // Ignore cleanup failure for non-existent old channel
        }
        setStatusNote('Đã tạo mã kênh đồng bộ Firebase mới.');
      }
    }
  }, [syncChannelId, authUser, hydratedUid, pushWorkspaceToFirebase]);

  const triggerBlankFlash = useCallback(() => {
    if (config.blankFlashMs <= 0) return;
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    const flashDuration = Math.min(
      config.blankFlashMs,
      Math.max(60, config.intervalMs - 80)
    );
    setIsBlankFlash(true);
    flashTimeoutRef.current = window.setTimeout(() => {
      setIsBlankFlash(false);
      flashTimeoutRef.current = null;
    }, flashDuration);
  }, [config.blankFlashMs, config.intervalMs]);

  useEffect(() => {
    return () => {
      if (flashTimeoutRef.current !== null) {
        window.clearTimeout(flashTimeoutRef.current);
      }
    };
  }, []);

  const stepNext = useCallback(
    (fromAuto = false) => {
      if (validItems.length === 0) {
        setIsPlaying(false);
        return;
      }

      const item = validItems[safeIndex];
      const totalTicks = getTotalTicksForItem(
        item.quantity,
        config.repeatByQuantity,
        config.qtyStep
      );

      if (safeTickIndex + 1 < totalTicks) {
        setTickIndex(safeTickIndex + 1);
        triggerBlankFlash();
        if (config.beepEnabled) playStepBeep(false);
        return;
      }

      const nextIdx = safeIndex + Math.max(1, config.rowStep);
      if (nextIdx < validItems.length) {
        const sameCode = validItems[nextIdx].code === item.code;
        setActiveIndex(nextIdx);
        setTickIndex(0);
        if (sameCode) triggerBlankFlash();
        if (config.beepEnabled) playStepBeep(true);
        return;
      }

      if (config.loop) {
        setActiveIndex(0);
        setTickIndex(0);
        if (validItems[0].code === item.code) triggerBlankFlash();
        if (config.beepEnabled) playStepBeep(true);
        return;
      }

      if (fromAuto) {
        setIsPlaying(false);
      }
    },
    [
      validItems,
      safeIndex,
      safeTickIndex,
      config.repeatByQuantity,
      config.qtyStep,
      config.rowStep,
      config.loop,
      config.beepEnabled,
      triggerBlankFlash,
    ]
  );

  const stepPrev = useCallback(() => {
    if (validItems.length === 0) return;

    if (safeTickIndex > 0) {
      setTickIndex(safeTickIndex - 1);
      return;
    }

    if (safeIndex > 0) {
      const prevIdx = Math.max(0, safeIndex - Math.max(1, config.rowStep));
      const prevTicks = getTotalTicksForItem(
        validItems[prevIdx].quantity,
        config.repeatByQuantity,
        config.qtyStep
      );
      setActiveIndex(prevIdx);
      setTickIndex(Math.max(0, prevTicks - 1));
    }
  }, [
    validItems,
    safeIndex,
    safeTickIndex,
    config.rowStep,
    config.repeatByQuantity,
    config.qtyStep,
  ]);

  const jumpProductNext = useCallback(() => {
    if (validItems.length === 0) return;
    const nextIdx = safeIndex + Math.max(1, config.rowStep);
    if (nextIdx < validItems.length) {
      setActiveIndex(nextIdx);
      setTickIndex(0);
    } else if (config.loop) {
      setActiveIndex(0);
      setTickIndex(0);
    }
  }, [validItems.length, safeIndex, config.rowStep, config.loop]);

  const jumpProductPrev = useCallback(() => {
    if (validItems.length === 0) return;
    const prevIdx = Math.max(0, safeIndex - Math.max(1, config.rowStep));
    setActiveIndex(prevIdx);
    setTickIndex(0);
  }, [validItems.length, safeIndex, config.rowStep]);

  const handleRestart = useCallback(() => {
    setActiveIndex(0);
    setTickIndex(0);
    setIsBlankFlash(false);
  }, []);

  const jumpToGlobalStep = useCallback(
    (targetStep: number, playAudioFeedback = true) => {
      const itemsNow = latestStateRef.current.validItems;
      const cfgNow = latestStateRef.current.config;
      if (itemsNow.length === 0) return false;

      const rowStep = Math.max(1, cfgNow.rowStep);
      const sequence: Array<{ itemIdx: number; tickIdx: number; code: string }> =
        [];
      for (let idx = 0; idx < itemsNow.length; idx += rowStep) {
        const item = itemsNow[idx];
        const ticks = getTotalTicksForItem(
          item.quantity,
          cfgNow.repeatByQuantity,
          cfgNow.qtyStep
        );
        for (let t = 0; t < ticks; t += 1) {
          sequence.push({ itemIdx: idx, tickIdx: t, code: item.code });
        }
      }
      if (sequence.length === 0) return false;

      let resolvedStep = targetStep;
      if (resolvedStep >= sequence.length) {
        if (!cfgNow.loop) {
          return false;
        }
        resolvedStep = resolvedStep % sequence.length;
      }

      const prevEntry = sequence[Math.max(0, resolvedStep - 1)];
      const nextEntry = sequence[resolvedStep];
      setActiveIndex(nextEntry.itemIdx);
      setTickIndex(nextEntry.tickIdx);

      if (resolvedStep > 0 && prevEntry && prevEntry.code === nextEntry.code) {
        triggerBlankFlash();
        if (playAudioFeedback && cfgNow.beepEnabled) playStepBeep(false);
      } else if (playAudioFeedback && cfgNow.beepEnabled) {
        playStepBeep(true);
      }
      return true;
    },
    [triggerBlankFlash]
  );

  // Real-time lockstep playback & cross-device check progress channel
  const effectiveSyncChannelId = authUser
    ? (activeSharedSession?.channelId ?? syncChannelId)
    : (qrSession?.channelId ?? syncChannelId);

  const activeLiveChannelId = authUser
    ? effectiveSyncChannelId
    : qrSession?.channelId || '';

  const pushWebCheckProgress = useCallback(
    (
      cursorIndex: number,
      status: CheckProgressStatus,
      lastCodeOverride?: string
    ) => {
      if (!activeLiveChannelId) return;
      const cur = latestStateRef.current;
      const total = Math.max(0, cur.overallStepTotal);
      const clampedCursor = Math.min(Math.max(0, Math.round(cursorIndex)), total);
      const label =
        authUser?.displayName ||
        authUser?.email ||
        qrSession?.accountLabel ||
        'Web QRBatch';
      lastLocalProgressPushMsRef.current = Date.now();
      void publishCheckProgress(activeLiveChannelId, {
        cursorIndex: clampedCursor,
        totalSteps: total,
        status,
        queueSignature: computeQueueSignature(cur.validItems, total),
        lastCode: lastCodeOverride ?? activeItem?.code ?? '',
        updatedByLabel: label,
        updatedBySource: 'web',
      });
    },
    [activeLiveChannelId, authUser, qrSession, activeItem?.code]
  );

  // Subscribe to cross-device pause/resume progress (/syncChannels/{channelId}/live/progress)
  useEffect(() => {
    if (!authReady || !activeLiveChannelId) {
      setLiveCheckProgress(null);
      return;
    }
    const unsub = subscribeCheckProgress(
      activeLiveChannelId,
      (progress) => {
        setLiveCheckProgress(progress);
        if (!progress || !progress.fromServer) return;
        // Ignore echo of our own immediate local write
        if (progress.updatedAtMs <= lastLocalProgressPushMsRef.current + 600) {
          return;
        }
        const key = `${progress.cursorIndex}:${progress.status}:${progress.updatedAtMs}`;
        if (key === lastAppliedProgressKeyRef.current) return;
        lastAppliedProgressKeyRef.current = key;

        const cur = latestStateRef.current;
        if (cur.validItems.length === 0 || cur.overallStepTotal <= 0) return;

        // If another device paused or stepped while Web is paused, align Web cursor automatically
        if (!isPlayingRef.current && progress.cursorIndex < cur.overallStepTotal) {
          jumpToGlobalStep(progress.cursorIndex, false);
        }
      },
      () => {
        // Non-fatal progress listener error
      }
    );
    return () => unsub();
  }, [authReady, activeLiveChannelId, jumpToGlobalStep]);

  const effectiveOwnerSecret = authUser
    ? ownerSecret
    : (qrSession?.ownerSecret ?? '');

  // Subscribe to ONLY the signed-in opener's own check sessions (works identically for Email/Google AND QR login)
  useEffect(() => {
    if (!authReady) {
      setOwnCheckSessions([]);
      return;
    }
    if (authUser && syncChannelId && cloudHydrated) {
      const unsub = subscribeOwnedCheckSessions(
        syncChannelId,
        (list) => setOwnCheckSessions(list),
        () => {
          // Non-fatal sessions listener error
        }
      );
      return () => unsub();
    }
    if (
      !authUser &&
      qrSession &&
      qrHydratedChannel === qrSession.channelId &&
      isValidOwnerSecretFormat(qrSession.ownerSecret ?? '')
    ) {
      const unsub = subscribeOpenerRegistryCheckSessions(
        qrSession.channelId,
        qrSession.ownerSecret!,
        (list) => setOwnCheckSessions(list),
        () => {
          // Non-fatal QR registry sessions listener error
        }
      );
      return () => unsub();
    }
    setOwnCheckSessions([]);
  }, [
    authReady,
    authUser,
    syncChannelId,
    cloudHydrated,
    qrSession,
    qrHydratedChannel,
  ]);

  // Keep private /sessionRegistries/{ownerSecret} synced so opener's paired Android/iOS/QR Web devices list only their own sessions
  useEffect(() => {
    if (
      !authUser ||
      !cloudHydrated ||
      !syncChannelId ||
      !isValidOwnerSecretFormat(ownerSecret)
    ) {
      return;
    }
    const ids = ownCheckSessions.map((s) => s.id);
    void syncSessionRegistry(ownerSecret, syncChannelId, ids);
  }, [authUser, cloudHydrated, syncChannelId, ownerSecret, ownCheckSessions]);

  // Subscribe ONLY to check sessions in shared channels where this account's email was explicitly added
  const sharedChannelIdsKey = useMemo(() => {
    const ids = Array.from(
      new Set(
        sharedSessions
          .map((m) => m.channelId)
          .filter((id) => id && id !== syncChannelId)
      )
    ).sort();
    return ids.join(',');
  }, [sharedSessions, syncChannelId]);

  useEffect(() => {
    const myEmail = authUser?.email?.trim().toLowerCase() ?? '';
    if (!authReady || !authUser || !myEmail || !sharedChannelIdsKey) {
      setInvitedCheckSessionsByChannel({});
      return;
    }
    const channelIds = sharedChannelIdsKey.split(',').filter(Boolean);
    const unsubs = channelIds.map((chId) =>
      subscribeInvitedCheckSessions(
        chId,
        myEmail,
        (list) => {
          setInvitedCheckSessionsByChannel((prev) => ({
            ...prev,
            [chId]: list,
          }));
        },
        () => {
          // Non-fatal invited sessions listener error
        }
      )
    );
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, authUser, sharedChannelIdsKey]);

  const visibleCheckSessions = useMemo<VisibleCheckSession[]>(() => {
    const map = new Map<string, VisibleCheckSession>();
    for (const s of ownCheckSessions) {
      map.set(`${s.channelId}:${s.id}`, { ...s, isOwner: true });
    }
    for (const list of Object.values(invitedCheckSessionsByChannel)) {
      for (const s of list) {
        const key = `${s.channelId}:${s.id}`;
        if (!map.has(key)) {
          map.set(key, { ...s, isOwner: false });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'active' ? -1 : 1;
      }
      return b.updatedAtMs - a.updatedAtMs;
    });
  }, [ownCheckSessions, invitedCheckSessionsByChannel]);

  const activeCheckSessionsCount = useMemo(
    () => visibleCheckSessions.filter((s) => s.status === 'active').length,
    [visibleCheckSessions]
  );

  const ensureChannelMembershipForEmail = useCallback(
    async (memberEmail: string, sessionName: string) => {
      if (!authUser || !syncChannelId) return;
      const normalized = memberEmail.trim().toLowerCase();
      if (!normalized || !normalized.includes('@')) return;
      const myEmail = authUser.email?.trim().toLowerCase() ?? '';
      if (myEmail && normalized === myEmail) return;
      const alreadyInvited = ownedMembers.some(
        (m) => m.memberEmail.trim().toLowerCase() === normalized
      );
      if (alreadyInvited) return;
      try {
        await inviteSessionMember({
          channelId: syncChannelId,
          ownerId: authUser.uid,
          ownerEmail: myEmail,
          ownerName:
            authUser.displayName || myEmail.split('@')[0] || 'Chủ phiên',
          sessionName,
          memberEmail: normalized,
          role: 'member',
        });
      } catch {
        // Non-blocking: membership might already exist
      }
    },
    [authUser, syncChannelId, ownedMembers]
  );

  const handleCreateCheckSession = useCallback(
    async (name: string, description: string, allowedEmails: string[]) => {
      const targetChannelId = authUser
        ? syncChannelId
        : (qrSession?.channelId ?? '');
      if ((!authUser && !qrSession) || !targetChannelId) {
        throw new Error('Vui lòng đăng nhập tài khoản để tạo phiên kiểm.');
      }
      const creatorLabel = (
        authUser
          ? authUser.displayName || authUser.email?.split('@')[0] || 'Chủ phiên'
          : qrSession?.accountLabel || 'Chủ phiên'
      ).trim();
      const myEmail = authUser?.email?.trim().toLowerCase() ?? '';
      const cleanEmails = Array.from(
        new Set(
          allowedEmails
            .map((e) => e.trim().toLowerCase())
            .filter((e) => e.includes('@') && e !== myEmail)
        )
      );
      const memberLabels = cleanEmails.map((email) => {
        const matched = ownedMembers.find(
          (m) => m.memberEmail.trim().toLowerCase() === email
        );
        return (matched?.memberName || email.split('@')[0] || email).trim();
      });

      let secretToUse = effectiveOwnerSecret;
      if (!authUser && qrSession && !isValidOwnerSecretFormat(secretToUse)) {
        secretToUse = generateOwnerSecret();
        setQrSession((prev) =>
          prev ? { ...prev, ownerSecret: secretToUse } : prev
        );
      }

      await createCheckSession(targetChannelId, {
        name,
        description,
        createdByLabel: creatorLabel,
        createdBySource: 'web',
        totalSteps: overallStepTotal,
        members: [creatorLabel, ...memberLabels],
        allowedEmails: cleanEmails,
        ownerId: authUser?.uid,
        ownerSecret: secretToUse,
      });
      if (authUser) {
        for (const email of cleanEmails) {
          void ensureChannelMembershipForEmail(email, name);
        }
      }
    },
    [
      authUser,
      qrSession,
      syncChannelId,
      effectiveOwnerSecret,
      ownedMembers,
      overallStepTotal,
      ensureChannelMembershipForEmail,
    ]
  );

  const handleAddMemberToCheckSession = useCallback(
    async (session: VisibleCheckSession, email: string) => {
      if (
        !session.isOwner ||
        (!authUser && (!qrSession || !isValidOwnerSecretFormat(effectiveOwnerSecret)))
      ) {
        return;
      }
      const normalized = email.trim().toLowerCase();
      const myEmail = authUser?.email?.trim().toLowerCase() ?? '';
      if (myEmail && normalized === myEmail) {
        throw new Error('Bạn đã là người mở phiên kiểm này.');
      }
      const matched = ownedMembers.find(
        (m) => m.memberEmail.trim().toLowerCase() === normalized
      );
      await addMemberToCheckSession(session.channelId, session, {
        email: normalized,
        label: matched?.memberName || normalized.split('@')[0],
        ownerSecret: effectiveOwnerSecret,
      });
      if (authUser) {
        await ensureChannelMembershipForEmail(normalized, session.name);
      }
    },
    [
      authUser,
      qrSession,
      effectiveOwnerSecret,
      ownedMembers,
      ensureChannelMembershipForEmail,
    ]
  );

  const handleRemoveMemberFromCheckSession = useCallback(
    async (session: VisibleCheckSession, email: string) => {
      if (
        !session.isOwner ||
        (!authUser && (!qrSession || !isValidOwnerSecretFormat(effectiveOwnerSecret)))
      ) {
        return;
      }
      await removeMemberFromCheckSession(
        session.channelId,
        session,
        email,
        effectiveOwnerSecret
      );
    },
    [authUser, qrSession, effectiveOwnerSecret]
  );

  const handleEndCheckSession = useCallback(
    async (session: VisibleCheckSession) => {
      if (!session.isOwner) return;
      const doneSteps = Math.max(
        session.completedSteps,
        liveCheckProgress?.cursorIndex ?? 0
      );
      const total = Math.max(session.totalSteps, overallStepTotal);
      await endCheckSession(session.channelId, session.id, {
        completedSteps: doneSteps,
        totalSteps: total,
        ownerSecret: effectiveOwnerSecret,
      });
    },
    [liveCheckProgress?.cursorIndex, overallStepTotal, effectiveOwnerSecret]
  );

  const handleDeleteCheckSession = useCallback(
    async (session: VisibleCheckSession) => {
      if (!session.isOwner) return;
      if (authUser) {
        await deleteCheckSession(session.channelId, session.id);
        if (isValidOwnerSecretFormat(ownerSecret)) {
          void removeSessionFromRegistry(
            ownerSecret,
            session.channelId,
            session.id
          );
        }
        return;
      }
      if (qrSession && isValidOwnerSecretFormat(effectiveOwnerSecret)) {
        if (session.status === 'active') {
          await endCheckSession(session.channelId, session.id, {
            completedSteps: session.completedSteps,
            totalSteps: session.totalSteps,
            ownerSecret: effectiveOwnerSecret,
          });
        }
        await removeSessionFromRegistry(
          effectiveOwnerSecret,
          session.channelId,
          session.id
        );
      }
    },
    [authUser, qrSession, ownerSecret, effectiveOwnerSecret]
  );

  const handleResumeFromProgress = useCallback(() => {
    if (!liveCheckProgress || overallStepTotal <= 0) return;
    const targetStep = Math.min(
      Math.max(0, liveCheckProgress.cursorIndex),
      Math.max(0, overallStepTotal - 1)
    );
    jumpToGlobalStep(targetStep, true);
    setIsPlaying(true);
    pushWebCheckProgress(targetStep, 'running');
  }, [liveCheckProgress, overallStepTotal, jumpToGlobalStep, pushWebCheckProgress]);

  useEffect(() => {
    if (!authReady || !activeLiveChannelId) return;

    const subscribedAtMs = Date.now();
    let isFirstSnapshot = true;

    const clearRemoteTimers = () => {
      if (remoteRunWatchdogRef.current !== null) {
        window.clearTimeout(remoteRunWatchdogRef.current);
        remoteRunWatchdogRef.current = null;
      }
      if (remoteFastStartTimerRef.current !== null) {
        window.clearTimeout(remoteFastStartTimerRef.current);
        remoteFastStartTimerRef.current = null;
      }
    };

    const unsub = subscribeLiveRunSignal(
      activeLiveChannelId,
      (signal: LiveRunSignal) => {
        const signalKey = `${signal.runId}:${signal.action}:${signal.stepIndex}`;
        const ageMs = Date.now() - signal.updatedAtMs;

        if (isFirstSnapshot) {
          isFirstSnapshot = false;
          // Ignore historical/stale signals already sitting in Firestore when opening the page
          if (
            signal.action === 'stop' ||
            ageMs > 15000 ||
            signal.updatedAtMs < subscribedAtMs - 15000
          ) {
            lastHandledLiveRunKeyRef.current = signalKey;
            return;
          }
        }

        if (signal.source !== 'android') return;
        if (signalKey === lastHandledLiveRunKeyRef.current) return;
        lastHandledLiveRunKeyRef.current = signalKey;

        if (signal.action === 'start') {
          clearRemoteTimers();
          if (latestStateRef.current.validItems.length === 0) return;

          setActiveView('runner');
          jumpToGlobalStep(signal.stepIndex, true);

          const stepDrivenByApp = signal.intervalMs >= 450;
          setRemoteRunLock({
            runId: signal.runId,
            stepDrivenByApp,
            stepIndex: signal.stepIndex,
            totalCycles: signal.totalCycles,
            waitingCountdown: signal.startDelayMs > 0,
          });

          const isResume = signal.stepIndex > 0;
          if (stepDrivenByApp) {
            setIsPlaying(true);
            setStatusNote(
              signal.startDelayMs > 0
                ? `App Android đã bấm ${isResume ? 'Tiếp tục' : 'Bắt đầu'} — đang đếm ngược ${(signal.startDelayMs / 1000).toFixed(1)}s để click khớp từng mã QR (${signal.stepIndex + 1}/${signal.totalCycles}).`
                : `Đang ${isResume ? 'tiếp tục chạy' : 'chạy'} đồng bộ trực tiếp với App Android (${signal.stepIndex + 1}/${signal.totalCycles}).`
            );
          } else {
            // Ultra-fast mode (<450ms): hold target QR during Android's countdown, then tick in lockstep
            setIsPlaying(false);
            const waitMs = Math.max(0, signal.startDelayMs);
            setStatusNote(
              `App Android đã bấm ${isResume ? 'Tiếp tục' : 'Bắt đầu'} tốc độ cao (${signal.intervalMs}ms) — tự chạy cùng từ lượt ${signal.stepIndex + 1}/${signal.totalCycles} sau ${(waitMs / 1000).toFixed(1)}s.`
            );
            remoteFastStartTimerRef.current = window.setTimeout(() => {
              remoteFastStartTimerRef.current = null;
              setRemoteRunLock((prev) =>
                prev && prev.runId === signal.runId
                  ? { ...prev, waitingCountdown: false }
                  : prev
              );
              setIsPlaying(true);
            }, waitMs);
          }

          const watchdogMs = Math.max(
            12000,
            signal.startDelayMs + signal.intervalMs * 4
          );
          remoteRunWatchdogRef.current = window.setTimeout(() => {
            remoteRunWatchdogRef.current = null;
            setRemoteRunLock((prev) =>
              prev && prev.runId === signal.runId ? null : prev
            );
            setIsPlaying(false);
          }, watchdogMs);
          return;
        }

        if (signal.action === 'step') {
          if (remoteRunWatchdogRef.current !== null) {
            window.clearTimeout(remoteRunWatchdogRef.current);
          }
          const moved = jumpToGlobalStep(signal.stepIndex, true);
          if (!moved) {
            setRemoteRunLock(null);
            setIsPlaying(false);
            setStatusNote('Đã hoàn tất toàn bộ danh sách mã QR đồng bộ với App Android.');
            return;
          }
          const stepDrivenByApp = signal.intervalMs >= 450;
          setRemoteRunLock({
            runId: signal.runId,
            stepDrivenByApp,
            stepIndex: signal.stepIndex,
            totalCycles: signal.totalCycles,
            waitingCountdown: false,
          });
          setIsPlaying(true);
          setStatusNote(
            `Đang chạy đồng bộ với App Android · Mã QR ${signal.stepIndex + 1}/${signal.totalCycles}`
          );

          const watchdogMs = Math.max(8000, signal.intervalMs * 4);
          remoteRunWatchdogRef.current = window.setTimeout(() => {
            remoteRunWatchdogRef.current = null;
            setRemoteRunLock((prev) =>
              prev && prev.runId === signal.runId ? null : prev
            );
            setIsPlaying(false);
          }, watchdogMs);
          return;
        }

        if (signal.action === 'stop') {
          clearRemoteTimers();
          setRemoteRunLock(null);
          setIsPlaying(false);
          setStatusNote(
            `App Android đã dừng chạy đồng bộ (đã thực hiện ${signal.stepIndex}/${signal.totalCycles} lượt).`
          );
        }
      }
    );

    return () => {
      clearRemoteTimers();
      unsub();
    };
  }, [authReady, activeLiveChannelId, jumpToGlobalStep]);

  const handleTogglePlay = useCallback(() => {
    if (validItems.length === 0) return;
    if (remoteRunLock) {
      // User manually clicked Pause/Stop on Web during Android-locked run
      if (remoteRunWatchdogRef.current !== null) {
        window.clearTimeout(remoteRunWatchdogRef.current);
        remoteRunWatchdogRef.current = null;
      }
      if (remoteFastStartTimerRef.current !== null) {
        window.clearTimeout(remoteFastStartTimerRef.current);
        remoteFastStartTimerRef.current = null;
      }
      const prevRunId = remoteRunLock.runId;
      setRemoteRunLock(null);
      setIsPlaying(false);
      if (activeLiveChannelId) {
        void publishLiveRunSignal(activeLiveChannelId, {
          runId: prevRunId,
          action: 'stop',
          stepIndex: remoteRunLock.stepIndex,
          intervalMs: config.intervalMs,
          startDelayMs: autoClickProfile.startDelayMs,
          offsetAfterQrMs: autoClickProfile.offsetAfterQrMs,
          totalCycles: Math.max(1, overallStepTotal),
          source: 'web',
        });
      }
      return;
    }
    setIsPlaying((prev) => {
      const nextPlaying = !prev;
      if (nextPlaying) {
        const atLastProduct =
          safeIndex + Math.max(1, config.rowStep) >= validItems.length;
        const atLastTick = safeTickIndex + 1 >= activeItemTotalTicks;
        let startStep = Math.max(0, overallStepCurrent - 1);
        if (atLastProduct && atLastTick && !config.loop) {
          setActiveIndex(0);
          setTickIndex(0);
          startStep = 0;
        }
        if (config.beepEnabled) playStepBeep(true);
        autoProgressStepCountRef.current = 0;
        pushWebCheckProgress(startStep, 'running');
      } else {
        // Paused on Web -> sync exact cursor immediately so Android/iPhone/other Web can resume here!
        pushWebCheckProgress(Math.max(0, overallStepCurrent - 1), 'paused');
      }
      return nextPlaying;
    });
  }, [
    validItems.length,
    remoteRunLock,
    activeLiveChannelId,
    config.intervalMs,
    autoClickProfile.startDelayMs,
    autoClickProfile.offsetAfterQrMs,
    overallStepTotal,
    overallStepCurrent,
    safeIndex,
    safeTickIndex,
    activeItemTotalTicks,
    config.rowStep,
    config.loop,
    config.beepEnabled,
    pushWebCheckProgress,
  ]);

  // Auto-runner interval timer (paused while Android drives exact step-by-step lockstep)
  const isAndroidStepLocked = Boolean(remoteRunLock?.stepDrivenByApp);
  useEffect(() => {
    if (!isPlaying || validItems.length === 0 || isAndroidStepLocked) return;

    const timer = window.setTimeout(() => {
      const nextStepZeroBased = overallStepCurrent;
      if (nextStepZeroBased >= overallStepTotal && !config.loop) {
        pushWebCheckProgress(overallStepTotal, 'completed');
      } else {
        autoProgressStepCountRef.current += 1;
        if (autoProgressStepCountRef.current % 5 === 0) {
          pushWebCheckProgress(
            Math.min(nextStepZeroBased, Math.max(0, overallStepTotal - 1)),
            'running'
          );
        }
      }
      stepNext(true);
    }, config.intervalMs);

    return () => window.clearTimeout(timer);
  }, [
    isPlaying,
    validItems.length,
    isAndroidStepLocked,
    config.intervalMs,
    config.loop,
    overallStepCurrent,
    overallStepTotal,
    stepNext,
    pushWebCheckProgress,
  ]);

  // Keyboard shortcuts (Space, ArrowLeft, ArrowRight, R, F, Escape)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
        return;
      }

      if (
        isTypingField ||
        pendingWorkbook ||
        activeView !== 'runner' ||
        isTableExpanded
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepNext(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPrev();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRestart();
      } else if ((e.key === 'f' || e.key === 'F') && validItems.length > 0) {
        e.preventDefault();
        setIsFullscreen((v) => !v);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isFullscreen,
    pendingWorkbook,
    activeView,
    isTableExpanded,
    validItems.length,
    handleTogglePlay,
    stepNext,
    stepPrev,
    handleRestart,
  ]);

  // Spreadsheet cell update handler
  const handleUpdateCell = useCallback(
    (rowIndex: number, field: CellField, value: string) => {
      setGridRows((prev) => {
        const next = prev.map((row, idx) => {
          if (idx !== rowIndex) return row;
          if (field === 'code') {
            const trimmed = value.trim();
            return {
              ...row,
              code: value,
              // Auto-default quantity to "1" when user types a code into a blank row
              quantity:
                trimmed.length > 0 && row.quantity.trim() === ''
                  ? '1'
                  : row.quantity,
            };
          }
          const normalizedQty = value
            .replace(/[\u2212\u2013\u2014-]/g, '')
            .replace(/[^0-9]/g, '');
          return {
            ...row,
            quantity: normalizedQty,
          };
        });
        return ensureSpreadsheetRows(next);
      });
    },
    []
  );

  // Direct Ctrl+V multi-row / multi-column paste handler into any cell
  const handlePasteMatrix = useCallback(
    (startRowIndex: number, startField: CellField, rawMatrix: string[][]) => {
      let matrix = rawMatrix;

      // Skip obvious header row when pasting at row 0
      if (
        startRowIndex === 0 &&
        matrix.length > 1 &&
        isLikelyHeaderText(matrix[0][0] ?? '')
      ) {
        matrix = matrix.slice(1);
      }

      if (matrix.length === 0) return;

      setPreviousGridRows(gridRows);

      setGridRows((prev) => {
        const next = [...prev];
        const neededLength = startRowIndex + matrix.length;
        while (next.length < neededLength) {
          next.push(createBlankGridRow());
        }

        matrix.forEach((cols, offset) => {
          const targetIdx = startRowIndex + offset;
          const existing = next[targetIdx];

          if (startField === 'code') {
            const pastedCode = (cols[0] ?? '').trim();
            const parsedQty = parsePositiveQuantity(cols[1] ?? '');

            next[targetIdx] = {
              ...existing,
              code: pastedCode,
              quantity:
                parsedQty !== null
                  ? String(parsedQty)
                  : pastedCode
                    ? existing.quantity.trim() || '1'
                    : existing.quantity,
            };
          } else {
            // Pasting directly into Quantity column (auto-converts -1 -> 1, -2 -> 2)
            const parsedQty = parsePositiveQuantity(cols[0] ?? '');
            const rawVal =
              parsedQty !== null
                ? String(parsedQty)
                : (cols[0] ?? '').replace(/[^0-9]/g, '');
            next[targetIdx] = {
              ...existing,
              quantity: rawVal,
            };
          }
        });

        return ensureSpreadsheetRows(next);
      });

      setStatusNote(
        `Đã dán ${matrix.length} dòng từ clipboard vào bảng (từ dòng ${startRowIndex + 1}).`
      );
    },
    [gridRows]
  );

  const handleAddBlankRows = useCallback((count: number) => {
    setGridRows((prev) => [...prev, ...createBlankGridRows(count)]);
  }, []);

  const handleDeleteRow = useCallback((rowIndex: number) => {
    setGridRows((prev) => {
      const next = prev.filter((_, idx) => idx !== rowIndex);
      return ensureSpreadsheetRows(next);
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setPreviousGridRows(gridRows);
    setIsPlaying(false);
    setGridRows(createBlankGridRows(MIN_SPREADSHEET_ROWS));
    setActiveIndex(0);
    setTickIndex(0);
    setStatusNote(`Đã làm trống bảng với ${MIN_SPREADSHEET_ROWS} dòng sẵn sàng nhập.`);
  }, [gridRows]);

  const handleLoadSample = useCallback(() => {
    setPreviousGridRows(gridRows);
    setIsPlaying(false);
    setGridRows(productsToGridRows(DEFAULT_SAMPLE_ITEMS));
    setActiveIndex(0);
    setTickIndex(0);
    setStatusNote('Đã nạp 5 mã sản phẩm mẫu kèm dòng trống sẵn ở dưới.');
  }, [gridRows]);

  const handleUndo = useCallback(() => {
    if (!previousGridRows) return;
    setGridRows(previousGridRows);
    setPreviousGridRows(null);
    setStatusNote(null);
  }, [previousGridRows]);

  // Excel file upload handler
  const handleExcelFile = useCallback(async (file: File) => {
    setErrorMessage(null);
    const validExtensions = /\.(xlsx|xls|csv)$/i;
    if (!validExtensions.test(file.name)) {
      setErrorMessage(
        'Định dạng tệp không hỗ trợ. Vui lòng chọn file Excel (.xlsx, .xls) hoặc .csv.'
      );
      return;
    }

    try {
      const workbook = await parseExcelFile(file);
      setIsPlaying(false);
      setPendingWorkbook(workbook);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Không thể đọc file Excel. Vui lòng kiểm tra lại định dạng tệp.'
      );
    }
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleExcelFile(file);
    }
    e.target.value = '';
  };

  const handleTriggerFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleConfirmImport = (
    importedItems: ProductItem[],
    mode: 'replace' | 'append'
  ) => {
    setPreviousGridRows(gridRows);

    if (mode === 'replace') {
      setGridRows(productsToGridRows(importedItems));
      setActiveIndex(0);
      setTickIndex(0);
    } else {
      const merged = [...validItems, ...importedItems];
      setGridRows(productsToGridRows(merged));
    }

    setIsPlaying(false);
    setPendingWorkbook(null);
    setActiveView('runner');
    setStatusNote(`Đã nhập ${importedItems.length} mã sản phẩm từ file Excel.`);
  };

  const handleUpdateConfig = (patch: Partial<RunnerConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateAutoClickProfile = (patch: Partial<AutoClickProfile>) => {
    setAutoClickProfile((prev) => ({ ...prev, ...patch }));
  };

  const activeAccountLabel = authUser
    ? authUser.displayName || authUser.email || 'Tài khoản Google'
    : qrSession?.accountLabel ?? null;

  const authModalNode = showAuthModal ? (
    <AuthModal
      authUser={authUser}
      qrSession={qrSession}
      syncChannelId={syncChannelId}
      apkRepo={apkRepo}
      onClose={() => setShowAuthModal(false)}
      onSignInGoogle={handleSignInGoogle}
      onSignInEmailPassword={handleSignInEmailPassword}
      onSignUpEmailPassword={handleSignUpEmailPassword}
      onSignOutGoogle={handleSignOutGoogle}
      onRotateSyncChannel={handleRotateSyncChannel}
      onQrLoginSuccess={handleQrLoginSuccess}
      onSignOutQrSession={handleSignOutQrSession}
    />
  ) : null;

  if (isMobileGoogleAuth) {
    return (
      <MobileGoogleAuthScreen
        authUser={authUser}
        authReady={authReady}
        cloudHydrated={cloudHydrated}
        cloudSyncStatus={cloudSyncStatus}
        cloudSyncError={cloudSyncError}
        syncChannelId={syncChannelId}
        ownerSecret={ownerSecret}
        apkRepo={apkRepo}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onSyncNow={handleSyncNow}
        onExitMobileAuth={() => {
          setIsMobileGoogleAuth(false);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('mobile_auth');
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    );
  }

  if (showWelcome) {
    return (
      <>
        <WelcomeScreen
          isSignedIn={Boolean(authUser || qrSession)}
          accountLabel={activeAccountLabel}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onStartWorkspace={handleStartWorkspace}
          onOpenAuthModal={() => setShowAuthModal(true)}
          onOpenAutoClickTab={() => {
            handleStartWorkspace(true);
            setActiveView('autoclick');
          }}
        />
        {authModalNode}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#faf8ff] text-[#131b2e] dark:bg-[#0b1120] dark:text-[#f1f5f9] transition-colors">
      {/* Hidden Global Excel File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Stitch 3-Zone Top Navigation Bar (Compact 48px on mobile, 56px on desktop) */}
      <header className="no-print sticky top-0 z-40 h-12 md:h-14 pt-safe bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-b border-[#c3c6d7] dark:border-[#2a364f] transition-colors">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-full flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand Identity */}
          <button
            type="button"
            onClick={() => setActiveView('runner')}
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 cursor-pointer group min-h-[40px]"
          >
            <span className="w-7 h-7 rounded-lg bg-[#2563eb] group-hover:bg-[#004ac6] transition-colors flex items-center justify-center text-white shadow-xs">
              <QrCode className="w-4 h-4" />
            </span>
            <span className="font-display text-[16px] sm:text-[17px] font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9] whitespace-nowrap">
              QRBatch
            </span>
          </button>

          {/* Center: Desktop/Tablet Navigation Tabs (Hidden on mobile where bottom tab bar anchors nav) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-5 lg:gap-7 h-full overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              onClick={() => setActiveView('runner')}
              className={`h-full flex items-center border-b-2 text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'runner'
                  ? 'border-[#004ac6] text-[#004ac6] dark:border-[#60a5fa] dark:text-[#60a5fa] font-semibold'
                  : 'border-transparent text-[#434655] dark:text-[#b6c2d9] font-medium hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
              }`}
            >
              Trình chạy QR
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('sessions');
              }}
              className={`h-full flex items-center gap-1.5 border-b-2 text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'sessions'
                  ? 'border-[#004ac6] text-[#004ac6] dark:border-[#60a5fa] dark:text-[#60a5fa] font-semibold'
                  : 'border-transparent text-[#434655] dark:text-[#b6c2d9] font-medium hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
              }`}
            >
              <span>Phiên kiểm</span>
              {activeCheckSessionsCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold leading-none">
                  {activeCheckSessionsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('print');
              }}
              className={`h-full flex items-center border-b-2 text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'print'
                  ? 'border-[#004ac6] text-[#004ac6] dark:border-[#60a5fa] dark:text-[#60a5fa] font-semibold'
                  : 'border-transparent text-[#434655] dark:text-[#b6c2d9] font-medium hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
              }`}
            >
              In lưới QR
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('autoclick');
              }}
              className={`h-full flex items-center border-b-2 text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'autoclick'
                  ? 'border-[#004ac6] text-[#004ac6] dark:border-[#60a5fa] dark:text-[#60a5fa] font-semibold'
                  : 'border-transparent text-[#434655] dark:text-[#b6c2d9] font-medium hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
              }`}
            >
              Auto Click APK
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('account');
              }}
              className={`h-full flex items-center border-b-2 text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'account'
                  ? 'border-[#004ac6] text-[#004ac6] dark:border-[#60a5fa] dark:text-[#60a5fa] font-semibold'
                  : 'border-transparent text-[#434655] dark:text-[#b6c2d9] font-medium hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
              }`}
            >
              Tài khoản & Đồng bộ
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('guide');
              }}
              className={`h-full flex items-center border-b-2 text-[13.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'guide'
                  ? 'border-[#004ac6] text-[#004ac6] dark:border-[#60a5fa] dark:text-[#60a5fa] font-semibold'
                  : 'border-transparent text-[#434655] dark:text-[#b6c2d9] font-medium hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
              }`}
            >
              Hướng dẫn
            </button>
          </nav>

          {/* Right: Theme Toggle & Account Trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              title={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              className="inline-flex items-center justify-center w-9 h-9 md:w-8 md:h-8 rounded-lg bg-[#f2f3ff] hover:bg-[#eaedff] dark:bg-[#172033] dark:hover:bg-[#1f2a40] border border-[#c3c6d7] dark:border-[#2a364f] text-[#131b2e] dark:text-[#fbbf24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4 text-[#004ac6]" />
              )}
            </button>

            {authUser ? (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveView('account');
                }}
                title={`Đang đồng bộ Firebase (${authUser.email ?? 'Tài khoản'}) — Mở trang Tài khoản & Đồng bộ`}
                className="inline-flex items-center gap-1.5 sm:gap-2 h-9 md:h-8 px-2 sm:px-2.5 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-[#f2f3ff] hover:bg-[#eaedff] dark:bg-[#172033] dark:hover:bg-[#1f2a40] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover border border-[#c3c6d7] dark:border-[#2a364f]"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] text-[10px] font-bold flex items-center justify-center uppercase">
                    {(authUser.displayName || authUser.email || 'U').slice(0, 1)}
                  </span>
                )}
                <span className="hidden md:inline max-w-[130px] truncate font-medium">
                  {authUser.displayName || authUser.email}
                </span>
                <Cloud
                  className={`w-3.5 h-3.5 shrink-0 ${
                    cloudSyncStatus === 'error'
                      ? 'text-[#ba1a1a] dark:text-[#f87171]'
                      : cloudSyncStatus === 'syncing'
                        ? 'text-[#004ac6] dark:text-[#60a5fa]'
                        : 'text-[#006c49] dark:text-[#34d399]'
                  }`}
                />
              </button>
            ) : qrSession ? (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveView('account');
                }}
                title={`Đang đăng nhập (${qrSession.accountLabel}) — Mở trang Tài khoản & Đồng bộ`}
                className="inline-flex items-center gap-1.5 sm:gap-2 h-9 md:h-8 px-2 sm:px-2.5 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-[#f2f3ff] hover:bg-[#eaedff] dark:bg-[#172033] dark:hover:bg-[#1f2a40] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-5 h-5 rounded-full bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] text-[10px] font-bold flex items-center justify-center uppercase shrink-0">
                  {(qrSession.accountLabel || 'Q').slice(0, 1)}
                </span>
                <span className="hidden md:inline max-w-[130px] truncate font-medium">
                  {qrSession.accountLabel}
                </span>
                <Cloud
                  className={`w-3.5 h-3.5 shrink-0 ${
                    cloudSyncStatus === 'error'
                      ? 'text-[#ba1a1a] dark:text-[#f87171]'
                      : cloudSyncStatus === 'syncing'
                        ? 'text-[#004ac6] dark:text-[#60a5fa]'
                        : 'text-[#006c49] dark:text-[#34d399]'
                  }`}
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveView('account');
                }}
                className="inline-flex items-center gap-1.5 h-9 md:h-8 px-2.5 sm:px-3 text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] bg-[#f2f3ff] hover:bg-[#eaedff] dark:bg-[#172033] dark:hover:bg-[#1f2a40] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-[#004ac6] dark:text-[#60a5fa]" />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="no-print max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3 sm:pt-4">
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm text-[#93000a] dark:text-[#fca5a5] bg-[#ffdad6]/70 dark:bg-[#3b1518]/80 border border-[#ba1a1a]/30 dark:border-[#f87171]/35 rounded-xl"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#ba1a1a] dark:text-[#f87171]" />
              <span className="break-words">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="p-2 -mr-1 text-[#93000a] dark:text-[#fca5a5] hover:bg-[#ffdad6] dark:hover:bg-[#521e23] rounded-lg cursor-pointer shrink-0"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active Shared Check Session Banner */}
      {authUser && activeSharedSession && (
        <div className="no-print max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 sm:px-4 py-2 text-xs bg-[#dbe1ff]/65 dark:bg-[#1e3258]/75 border border-[#004ac6]/25 dark:border-[#60a5fa]/35 rounded-xl text-[#003ea8] dark:text-[#93c5fd]">
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Phiên kiểm chung:{' '}
                <strong className="text-[#131b2e] dark:text-white">
                  {activeSharedSession.sessionName}
                </strong>{' '}
                (Chủ phiên: {activeSharedSession.ownerName})
                {liveCheckProgress && liveCheckProgress.totalSteps > 0
                  ? ` · Tiến độ ${liveCheckProgress.cursorIndex}/${liveCheckProgress.totalSteps}`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={handleSwitchToOwnSession}
              className="h-7 px-2.5 text-[11px] font-semibold bg-white dark:bg-[#111827] text-[#004ac6] dark:text-[#60a5fa] border border-[#004ac6]/30 dark:border-[#60a5fa]/35 rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#172033] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Về phiên cá nhân
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport (Extra bottom padding on mobile to clear fixed bottom tab bar) */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-3 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:py-5">
        {activeView === 'runner' && (
          <div className="space-y-3 lg:space-y-0">
            {/* Mobile-only Workspace Pane Switcher (instant access to QR Runner or Product Table without scrolling 650px) */}
            <div
              role="tablist"
              aria-label="Chuyển đổi khung làm việc trên điện thoại"
              className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-[#eaedff] dark:bg-[#172033] border border-[#c3c6d7]/70 dark:border-[#2a364f] rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mobileRunnerPane === 'runner'}
                onClick={() => setMobileRunnerPane('runner')}
                className={`min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mobileRunnerPane === 'runner'
                    ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white shadow-xs'
                    : 'text-[#434655] dark:text-[#b6c2d9]'
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" />
                <span>Trình phát QR</span>
                {isPlaying && (
                  <span
                    className="w-2 h-2 rounded-full bg-[#006c49] dark:bg-[#6cf8bb] animate-pulse shrink-0"
                    aria-label="Đang chạy"
                  />
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileRunnerPane === 'table'}
                onClick={() => setMobileRunnerPane('table')}
                className={`min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  mobileRunnerPane === 'table'
                    ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white shadow-xs'
                    : 'text-[#434655] dark:text-[#b6c2d9]'
                }`}
              >
                <Table2 className="w-4 h-4 shrink-0" />
                <span>Bảng mã SP ({validItems.length})</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
              {/* Left Side (58% / 7 cols, or Full Width when Expanded): Built-in 2-Column Excel Spreadsheet */}
              <div
                className={`${
                  mobileRunnerPane === 'table' ? 'block' : 'hidden lg:block'
                } ${
                  isTableExpanded
                    ? 'lg:col-span-12'
                    : 'lg:col-span-7 xl:col-span-7'
                }`}
              >
                <ProductTable
                  gridRows={gridRows}
                  validItems={validItems}
                  rowIdToValidIndex={rowIdToValidIndex}
                  activeValidIndex={safeIndex}
                  currentUnit={currentUnit}
                  repeatByQuantity={config.repeatByQuantity}
                  isPlaying={isPlaying}
                  isExpanded={isTableExpanded}
                  canUndo={previousGridRows !== null}
                  statusNote={statusNote}
                  onDismissStatus={() => setStatusNote(null)}
                  onUndo={handleUndo}
                  onToggleExpand={() => {
                    setIsTableExpanded((prev) => {
                      if (!prev) setIsPlaying(false);
                      return !prev;
                    });
                  }}
                  onSelectValidIndex={(validIdx) => {
                    setActiveIndex(validIdx);
                    setTickIndex(0);
                  }}
                  onUpdateCell={handleUpdateCell}
                  onPasteMatrix={handlePasteMatrix}
                  onAddBlankRows={handleAddBlankRows}
                  onDeleteRow={handleDeleteRow}
                  onClearAll={handleClearAll}
                  onLoadSample={handleLoadSample}
                  onUploadFile={handleExcelFile}
                  onTriggerFilePicker={handleTriggerFilePicker}
                />
              </div>

              {/* Right Side (42% / 5 cols): Sticky QR Runner & Step/Jump Settings */}
              {!isTableExpanded && (
                <div
                  className={`${
                    mobileRunnerPane === 'runner' ? 'block' : 'hidden lg:block'
                  } lg:col-span-5 xl:col-span-5`}
                >
                  <RunnerPanel
                    items={validItems}
                    activeItem={activeItem}
                    activeIndex={safeIndex}
                    currentUnit={currentUnit}
                    qrPayload={qrPayload}
                    isPlaying={isPlaying}
                    isBlankFlash={isBlankFlash}
                    overallStepCurrent={overallStepCurrent}
                    overallStepTotal={overallStepTotal}
                    config={config}
                    onUpdateConfig={handleUpdateConfig}
                    onTogglePlay={handleTogglePlay}
                    onStepNext={() => {
                      stepNext(false);
                      pushWebCheckProgress(
                        Math.min(overallStepCurrent, Math.max(0, overallStepTotal - 1)),
                        'paused'
                      );
                    }}
                    onStepPrev={() => {
                      stepPrev();
                      pushWebCheckProgress(
                        Math.max(0, overallStepCurrent - 2),
                        'paused'
                      );
                    }}
                    onJumpProductNext={jumpProductNext}
                    onJumpProductPrev={jumpProductPrev}
                    onRestart={() => {
                      handleRestart();
                      pushWebCheckProgress(0, 'idle');
                    }}
                    onOpenFullscreen={() => setIsFullscreen(true)}
                    liveProgress={liveCheckProgress}
                    onResumeFromProgress={handleResumeFromProgress}
                    sessionJoinQrUri={
                      effectiveSyncChannelId
                        ? buildSessionJoinQrUri({
                            channelId: effectiveSyncChannelId,
                            sessionName:
                              activeSharedSession?.sessionName || 'Phiên kiểm chung',
                            ownerName:
                              activeSharedSession?.ownerName ||
                              authUser?.displayName ||
                              authUser?.email ||
                              qrSession?.accountLabel ||
                              'Chủ phiên',
                            apkRepo,
                          })
                        : undefined
                    }
                    sessionJoinTitle={
                      activeSharedSession?.sessionName || 'Phiên kiểm hiện tại'
                    }
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {activeView === 'sessions' && (
          <CheckSessionsView
            ownChannelId={effectiveSyncChannelId}
            sessions={visibleCheckSessions}
            ownedMembers={ownedMembers}
            ownerLabel={
              authUser?.displayName ||
              authUser?.email?.split('@')[0] ||
              qrSession?.accountLabel ||
              'Chủ phiên'
            }
            canCreateSessions={Boolean(
              (authUser && syncChannelId) || (qrSession && qrSession.channelId)
            )}
            totalSteps={overallStepTotal}
            completedSteps={liveCheckProgress?.cursorIndex ?? 0}
            isSignedIn={Boolean(authUser || qrSession)}
            onCreateSession={handleCreateCheckSession}
            onAddMemberToSession={handleAddMemberToCheckSession}
            onRemoveMemberFromSession={handleRemoveMemberFromCheckSession}
            onEndSession={handleEndCheckSession}
            onDeleteSession={handleDeleteCheckSession}
            onOpenRunner={(session) => {
              if (!session.isOwner) {
                const matched = sharedSessions.find(
                  (m) => m.channelId === session.channelId
                );
                if (
                  matched &&
                  activeSharedSession?.channelId !== session.channelId
                ) {
                  void handleJoinSharedSession(matched);
                }
              } else if (activeSharedSession) {
                handleSwitchToOwnSession();
              }
              setActiveView('runner');
            }}
            onOpenAccountMembers={() => setActiveView('account')}
          />
        )}

        {activeView === 'print' && (
          <PrintGridView items={validItems} config={config} />
        )}

        {activeView === 'autoclick' && (
          <AutoClickView
            profile={autoClickProfile}
            runnerConfig={config}
            qrBatchTotalSteps={overallStepTotal}
            qrBatchProductCount={validItems.length}
            onUpdateProfile={handleUpdateAutoClickProfile}
            userEmail={authUser?.email ?? null}
            qrSessionLabel={qrSession?.accountLabel ?? null}
            syncChannelId={effectiveSyncChannelId}
            apkRepo={apkRepo}
            onChangeApkRepo={setApkRepo}
            onReleaseDetected={setDetectedRelease}
            cloudSyncStatus={cloudSyncStatus}
            lastSyncedAt={lastSyncedAt}
            cloudSyncError={cloudSyncError}
            onOpenAccountSync={() => setActiveView('account')}
          />
        )}

        {activeView === 'account' && (
          <AccountSyncView
            authUser={authUser}
            qrSession={qrSession}
            syncChannelId={effectiveSyncChannelId}
            ownChannelId={syncChannelId}
            ownerSecret={effectiveOwnerSecret}
            activeSharedSession={activeSharedSession}
            ownedMembers={ownedMembers}
            sharedSessions={sharedSessions}
            liveProgress={liveCheckProgress}
            apkRepo={apkRepo}
            cloudSyncStatus={cloudSyncStatus}
            lastSyncedAt={lastSyncedAt}
            cloudSyncError={cloudSyncError}
            profile={autoClickProfile}
            runnerConfig={config}
            productCount={validItems.length}
            totalSteps={overallStepTotal}
            onSignInGoogle={handleSignInGoogle}
            onSignInEmailPassword={handleSignInEmailPassword}
            onSignUpEmailPassword={handleSignUpEmailPassword}
            onSignOutGoogle={handleSignOutGoogle}
            onQrLoginSuccess={handleQrLoginSuccess}
            onSignOutQrSession={handleSignOutQrSession}
            onSyncNow={handleSyncNow}
            onRotateSyncChannel={handleRotateSyncChannel}
            onJoinSharedSession={handleJoinSharedSession}
            onSwitchToOwnSession={handleSwitchToOwnSession}
            onLeaveSharedSession={handleLeaveSharedSession}
            onGoToAutoClick={() => setActiveView('autoclick')}
            onGoToRunner={() => setActiveView('runner')}
            onShowWelcome={() => setShowWelcome(true)}
          />
        )}

        {activeView === 'guide' && (
          <GuideView
            onTriggerFilePicker={handleTriggerFilePicker}
            onGoToRunner={() => setActiveView('runner')}
          />
        )}
      </main>

      {/* Fixed Mobile Bottom Navigation Bar (Thumb-Zone Ergonomics) */}
      <nav
        aria-label="Điều hướng di động"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-t border-[#c3c6d7] dark:border-[#2a364f] pb-safe"
      >
        <div className="grid grid-cols-6 h-14">
          {(
            [
              { id: 'runner', label: 'Chạy QR', icon: QrCode },
              { id: 'sessions', label: 'Phiên kiểm', icon: ClipboardList },
              { id: 'print', label: 'In lưới', icon: Printer },
              { id: 'autoclick', label: 'Auto Click', icon: Smartphone },
              { id: 'account', label: 'Tài khoản', icon: Cloud },
              { id: 'guide', label: 'Hướng dẫn', icon: BookOpen },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id !== 'runner') {
                    setIsPlaying(false);
                  }
                  setActiveView(tab.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  active
                    ? 'text-[#004ac6] dark:text-[#60a5fa]'
                    : 'text-[#434655] dark:text-[#94a3b8]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#004ac6] dark:bg-[#60a5fa]"
                  />
                )}
                <span className="relative inline-flex">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {tab.id === 'sessions' && activeCheckSessionsCount > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                      {activeCheckSessionsCount}
                    </span>
                  )}
                </span>
                <span className="text-[9.5px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* QR & Google Authentication Modal */}
      {authModalNode}

      {/* Excel Sheet & Column Mapping Modal */}
      {pendingWorkbook && (
        <ExcelMappingModal
          workbook={pendingWorkbook}
          onConfirm={handleConfirmImport}
          onClose={() => setPendingWorkbook(null)}
        />
      )}

      {/* Fullscreen High-Contrast Scanner Mode */}
      {isFullscreen && activeItem && (
        <FullscreenRunner
          activeItem={activeItem}
          activeIndex={safeIndex}
          totalItems={validItems.length}
          currentUnit={currentUnit}
          qrPayload={qrPayload}
          isPlaying={isPlaying}
          isBlankFlash={isBlankFlash}
          overallStepCurrent={overallStepCurrent}
          overallStepTotal={overallStepTotal}
          config={config}
          onTogglePlay={handleTogglePlay}
          onStepPrev={stepPrev}
          onStepNext={() => stepNext(false)}
          onRestart={handleRestart}
          onClose={() => setIsFullscreen(false)}
        />
      )}
    </div>
  );
}
