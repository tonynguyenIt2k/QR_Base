import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { AlertCircle, Cloud, QrCode, Upload, X } from 'lucide-react';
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
  productsToGridRows,
} from './utils/excel';
import {
  deleteSyncChannel,
  generateSyncChannelId,
  isValidChannelIdFormat,
  publishSyncChannel,
  saveUserWorkspace,
  subscribeSyncChannel,
  subscribeUserWorkspace,
  type SyncChannelSnapshot,
} from './utils/firebaseSync';
import {
  DEFAULT_APK_GITHUB_REPO,
  normalizeGithubRepo,
  type ApkReleaseInfo,
} from './utils/githubRelease';
import { buildQrPayload, getTotalTicksForItem, playStepBeep } from './utils/qr';
import type { QrLinkedSession } from './utils/qrAuth';
import { AccountSyncView } from './components/AccountSyncView';
import { AuthModal } from './components/AuthModal';
import { AutoClickView, type CloudSyncStatus } from './components/AutoClickView';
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
    if (!raw) return productsToGridRows(DEFAULT_SAMPLE_ITEMS);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return createBlankGridRows(MIN_SPREADSHEET_ROWS);
      }
      return productsToGridRows(parsed as ProductItem[]);
    }
  } catch {
    // Fallback to default sample with trailing blank rows
  }
  return productsToGridRows(DEFAULT_SAMPLE_ITEMS);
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
      return {
        channelId: parsed.channelId,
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
  const [qrSession, setQrSession] = useState<QrLinkedSession | null>(
    loadInitialQrSession
  );

  const [activeView, setActiveView] = useState<ActiveView>('runner');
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
  const [apkRepo, setApkRepo] = useState<string>(loadInitialApkRepo);
  const [detectedRelease, setDetectedRelease] = useState<ApkReleaseInfo | null>(
    null
  );
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudHydrated, setCloudHydrated] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] =
    useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [tickIndex, setTickIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBlankFlash, setIsBlankFlash] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [pendingWorkbook, setPendingWorkbook] = useState<ParsedWorkbook | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const flashTimeoutRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const lastSyncedSignatureRef = useRef<string>('');

  // Derive valid non-empty products for QR runner, print grid, and Excel export
  const validItems = useMemo(() => gridRowsToProducts(gridRows), [gridRows]);

  const rowIdToValidIndex = useMemo(() => {
    const map = new Map<string, number>();
    validItems.forEach((item, idx) => {
      map.set(item.id, idx);
    });
    return map;
  }, [validItems]);

  // Persist filled items and runner settings locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ITEMS_KEY, JSON.stringify(validItems));
    } catch {
      // Ignore storage quota errors
    }
  }, [validItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONFIG_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_AUTOCLICK_KEY,
        JSON.stringify(autoClickProfile)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [autoClickProfile]);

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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHANNEL_KEY, syncChannelId);
    } catch {
      // Ignore storage errors
    }
  }, [syncChannelId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_APK_REPO_KEY, apkRepo);
    } catch {
      // Ignore storage errors
    }
  }, [apkRepo]);

  const workspaceSignature = useMemo(
    () =>
      JSON.stringify({
        syncChannelId,
        apkRepo,
        items: validItems,
        runnerConfig: config,
        autoClickProfile,
        releaseVersion: detectedRelease?.versionName ?? '',
        releaseUrl: detectedRelease?.downloadUrl ?? '',
      }),
    [
      syncChannelId,
      apkRepo,
      validItems,
      config,
      autoClickProfile,
      detectedRelease,
    ]
  );

  const pushWorkspaceToFirebase = useCallback(
    async (
      uid: string,
      targetChannelId: string,
      signatureToMark: string
    ): Promise<void> => {
      setCloudSyncStatus('syncing');
      setCloudSyncError(null);
      try {
        const effectiveIntervalMs = autoClickProfile.syncWithQr
          ? config.intervalMs
          : Math.max(200, autoClickProfile.customIntervalMs);
        const effectiveTotalClicks = autoClickProfile.syncWithQr
          ? Math.max(1, overallStepTotal)
          : Math.max(1, autoClickProfile.customTotalClicks);

        await Promise.all([
          saveUserWorkspace(uid, {
            syncChannelId: targetChannelId,
            apkRepo,
            items: validItems,
            runnerConfig: config,
            autoClickProfile,
          }),
          publishSyncChannel(uid, targetChannelId, {
            intervalMs: effectiveIntervalMs,
            totalClicks: effectiveTotalClicks,
            startDelayMs: autoClickProfile.startDelayMs,
            offsetAfterQrMs: autoClickProfile.offsetAfterQrMs,
            randomJitterPx: autoClickProfile.randomJitterPx,
            screenWidth: autoClickProfile.screenWidth,
            screenHeight: autoClickProfile.screenHeight,
            productCount: validItems.length,
            rowStep: config.rowStep,
            qtyStep: config.qtyStep,
            repeatByQuantity: config.repeatByQuantity,
            points: autoClickProfile.points,
            apkRepo,
            apkVersionName: detectedRelease?.versionName ?? '',
            apkVersionCode: 0,
            apkDownloadUrl: detectedRelease?.downloadUrl ?? '',
          }),
        ]);
        lastSyncedSignatureRef.current = signatureToMark;
        setLastSyncedAt(Date.now());
        setCloudSyncStatus('synced');
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error ? err.message : 'Không thể đồng bộ lên Firebase.'
        );
      }
    },
    [
      autoClickProfile,
      apkRepo,
      config,
      detectedRelease,
      overallStepTotal,
      validItems,
    ]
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
    (snapshot: SyncChannelSnapshot) => {
      if (snapshot.apkRepo && normalizeGithubRepo(snapshot.apkRepo)) {
        setApkRepo(normalizeGithubRepo(snapshot.apkRepo));
      }
      setConfig((prev) => ({
        ...prev,
        intervalMs: snapshot.intervalMs,
        rowStep: snapshot.rowStep,
        qtyStep: snapshot.qtyStep,
        repeatByQuantity: snapshot.repeatByQuantity,
      }));
      setAutoClickProfile((prev) => ({
        ...prev,
        customIntervalMs: snapshot.intervalMs,
        customTotalClicks: snapshot.totalClicks,
        startDelayMs: snapshot.startDelayMs,
        offsetAfterQrMs: snapshot.offsetAfterQrMs,
        randomJitterPx: snapshot.randomJitterPx,
        screenWidth: snapshot.screenWidth,
        screenHeight: snapshot.screenHeight,
        points: snapshot.points.length > 0 ? snapshot.points : prev.points,
      }));
      if (snapshot.updatedAtMs) {
        setLastSyncedAt(snapshot.updatedAtMs);
      }
      setCloudSyncStatus('synced');
      setCloudSyncError(null);
    },
    []
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        setQrSession(null);
      } else {
        setCloudHydrated(false);
        setCloudSyncStatus('idle');
        setCloudSyncError(null);
        lastSyncedSignatureRef.current = '';
      }
    });
    return () => unsub();
  }, []);

  // Live subscription when signed in via Mobile QR (without Google session)
  useEffect(() => {
    if (!authReady || authUser || !qrSession) return;

    const unsub = subscribeSyncChannel(
      qrSession.channelId,
      (snapshot) => {
        if (!snapshot) return;
        applySyncChannelSnapshot(snapshot);
      },
      (err) => {
        setCloudSyncStatus('error');
        setCloudSyncError(err.message);
      }
    );

    return () => unsub();
  }, [authReady, authUser, qrSession, applySyncChannelSnapshot]);

  const apkRepoRef = useRef(apkRepo);
  apkRepoRef.current = apkRepo;
  const detectedReleaseRef = useRef(detectedRelease);
  detectedReleaseRef.current = detectedRelease;

  // Real-time Firestore workspace subscription (only when authenticated)
  useEffect(() => {
    if (!authReady || !authUser) return;

    const uid = authUser.uid;
    const unsub = subscribeUserWorkspace(
      uid,
      (remote) => {
        if (!remote) {
          setCloudHydrated(true);
          return;
        }
        const resolvedRepo =
          remote.apkRepo && normalizeGithubRepo(remote.apkRepo)
            ? normalizeGithubRepo(remote.apkRepo)
            : apkRepoRef.current;
        const remoteSig = JSON.stringify({
          syncChannelId: remote.syncChannelId,
          apkRepo: resolvedRepo,
          items: remote.items,
          runnerConfig: remote.runnerConfig,
          autoClickProfile: remote.autoClickProfile,
          releaseVersion: detectedReleaseRef.current?.versionName ?? '',
          releaseUrl: detectedReleaseRef.current?.downloadUrl ?? '',
        });
        if (remoteSig !== lastSyncedSignatureRef.current) {
          lastSyncedSignatureRef.current = remoteSig;
          setSyncChannelId(remote.syncChannelId);
          if (remote.apkRepo && normalizeGithubRepo(remote.apkRepo)) {
            setApkRepo(normalizeGithubRepo(remote.apkRepo));
          }
          setGridRows(
            remote.items.length > 0
              ? productsToGridRows(remote.items)
              : createBlankGridRows(MIN_SPREADSHEET_ROWS)
          );
          setConfig(remote.runnerConfig);
          setAutoClickProfile(remote.autoClickProfile);
        }
        if (remote.updatedAtMs) {
          setLastSyncedAt(remote.updatedAtMs);
        }
        setCloudSyncStatus('synced');
        setCloudHydrated(true);
      },
      (err) => {
        setCloudSyncStatus('error');
        setCloudSyncError(err.message);
        setCloudHydrated(true);
      }
    );

    return () => unsub();
  }, [authReady, authUser]);

  // Auto-debounced cloud sync when local spreadsheet, QR config, or Auto Click profile changes
  useEffect(() => {
    if (!authReady || !authUser || !cloudHydrated) return;
    if (workspaceSignature === lastSyncedSignatureRef.current) return;

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    const uid = authUser.uid;
    const channel = syncChannelId;
    const sig = workspaceSignature;

    syncTimerRef.current = window.setTimeout(() => {
      void pushWorkspaceToFirebase(uid, channel, sig);
    }, 700);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [
    authReady,
    authUser,
    cloudHydrated,
    syncChannelId,
    workspaceSignature,
    pushWorkspaceToFirebase,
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
      await signOut(auth);
      setStatusNote('Đã đăng xuất tài khoản đồng bộ Firebase.');
    } catch {
      // Ignore sign out errors
    }
  }, []);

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
      setQrSession(session);
      setSyncChannelId(session.channelId);
      applySyncChannelSnapshot(snapshot);
      try {
        localStorage.setItem(STORAGE_WELCOME_SEEN_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      setShowWelcome(false);
      setStatusNote(
        `Đã đăng nhập bằng mã QR (${session.accountLabel}) và đồng bộ dữ liệu trực tiếp.`
      );
    },
    [applySyncChannelSnapshot]
  );

  const handleSignOutQrSession = useCallback(() => {
    setQrSession(null);
    setCloudSyncStatus('idle');
    setCloudSyncError(null);
    setStatusNote('Đã ngắt kết nối phiên đăng nhập QR.');
  }, []);

  const handleSyncNow = useCallback(() => {
    if (!authUser) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    void pushWorkspaceToFirebase(
      authUser.uid,
      syncChannelId,
      workspaceSignature
    );
  }, [authUser, syncChannelId, workspaceSignature, pushWorkspaceToFirebase]);

  const handleRotateSyncChannel = useCallback(async () => {
    const oldChannel = syncChannelId;
    const nextChannel = generateSyncChannelId();
    setSyncChannelId(nextChannel);
    if (authUser) {
      const nextSig = JSON.stringify({
        syncChannelId: nextChannel,
        apkRepo,
        items: validItems,
        runnerConfig: config,
        autoClickProfile,
        releaseVersion: detectedRelease?.versionName ?? '',
        releaseUrl: detectedRelease?.downloadUrl ?? '',
      });
      await pushWorkspaceToFirebase(authUser.uid, nextChannel, nextSig);
      try {
        await deleteSyncChannel(oldChannel);
      } catch {
        // Ignore cleanup failure for non-existent old channel
      }
      setStatusNote('Đã tạo mã kênh đồng bộ Firebase mới.');
    }
  }, [
    syncChannelId,
    apkRepo,
    authUser,
    validItems,
    config,
    autoClickProfile,
    detectedRelease,
    pushWorkspaceToFirebase,
  ]);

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

  const handleTogglePlay = useCallback(() => {
    if (validItems.length === 0) return;
    setIsPlaying((prev) => {
      if (!prev) {
        const atLastProduct =
          safeIndex + Math.max(1, config.rowStep) >= validItems.length;
        const atLastTick = safeTickIndex + 1 >= activeItemTotalTicks;
        if (atLastProduct && atLastTick && !config.loop) {
          setActiveIndex(0);
          setTickIndex(0);
        }
        if (config.beepEnabled) playStepBeep(true);
      }
      return !prev;
    });
  }, [
    validItems.length,
    safeIndex,
    safeTickIndex,
    activeItemTotalTicks,
    config.rowStep,
    config.loop,
    config.beepEnabled,
  ]);

  // Auto-runner interval timer
  useEffect(() => {
    if (!isPlaying || validItems.length === 0) return;

    const timer = window.setTimeout(() => {
      stepNext(true);
    }, config.intervalMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, validItems.length, config.intervalMs, stepNext]);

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
          return {
            ...row,
            quantity: value,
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
            const pastedQtyRaw = (cols[1] ?? '').replace(/,/g, '').trim();
            const parsedQty = Number.parseInt(pastedQtyRaw, 10);
            const hasValidQty = !Number.isNaN(parsedQty) && parsedQty > 0;

            next[targetIdx] = {
              ...existing,
              code: pastedCode,
              quantity: hasValidQty
                ? String(parsedQty)
                : pastedCode
                  ? existing.quantity.trim() || '1'
                  : existing.quantity,
            };
          } else {
            // Pasting directly into Quantity column
            const rawVal = (cols[0] ?? '').replace(/[^0-9]/g, '');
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
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Hidden Global Excel File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveView('runner')}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            QRBatch
          </button>

          <nav
            aria-label="Điều hướng chính"
            className="flex items-center gap-6 text-sm font-medium overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => setActiveView('runner')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'runner'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Trình chạy QR
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveView('print');
              }}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'print'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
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
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'autoclick'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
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
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'account'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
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
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'guide'
                  ? 'border-blue-700 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Hướng dẫn
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {authUser ? (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveView('account');
                }}
                title={`Đang đồng bộ Firebase (${authUser.email ?? 'Tài khoản'}) — Mở trang Tài khoản & Đồng bộ`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cloud
                  className={`w-3.5 h-3.5 ${
                    cloudSyncStatus === 'error'
                      ? 'text-red-600'
                      : cloudSyncStatus === 'syncing'
                        ? 'text-blue-700'
                        : 'text-emerald-600'
                  }`}
                />
                <span className="hidden sm:inline max-w-[130px] truncate">
                  {authUser.displayName || authUser.email}
                </span>
              </button>
            ) : qrSession ? (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveView('account');
                }}
                title={`Đang đăng nhập qua QR (${qrSession.accountLabel}) — Mở trang Tài khoản & Đồng bộ`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline max-w-[130px] truncate">
                  {qrSession.accountLabel}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveView('account');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5 text-blue-700" />
                <span>Đăng nhập</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTriggerFilePicker}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Nhập file Excel</span>
            </button>
          </div>
        </div>
      </header>

      {/* Error Alert Banner */}
      {errorMessage && (
        <div className="no-print max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="p-1 text-red-500 hover:text-red-800 rounded"
              aria-label="Đóng thông báo lỗi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
        {activeView === 'runner' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Side (or Full Width when Expanded): Built-in 2-Column Excel Spreadsheet */}
            <div
              className={
                isTableExpanded
                  ? 'lg:col-span-12'
                  : 'lg:col-span-5 xl:col-span-5'
              }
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
              />
            </div>

            {/* Right Side: QR Runner & Step/Jump Settings (hidden while spreadsheet is expanded) */}
            {!isTableExpanded && (
              <div className="lg:col-span-7 xl:col-span-7">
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
                  onStepNext={() => stepNext(false)}
                  onStepPrev={stepPrev}
                  onJumpProductNext={jumpProductNext}
                  onJumpProductPrev={jumpProductPrev}
                  onRestart={handleRestart}
                  onOpenFullscreen={() => setIsFullscreen(true)}
                />
              </div>
            )}
          </div>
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
            syncChannelId={syncChannelId}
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
            syncChannelId={syncChannelId}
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
