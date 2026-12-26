import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  FileJson,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  QrCode,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AutoClickProfile, RunnerConfig } from '../types';
import {
  buildCompactSyncPayload,
  downloadAutoClickConfigJson,
} from '../utils/androidProjectGenerator';
import {
  fetchSyncChannelOnce,
  subscribeQrLoginSession,
  type CheckProgressSnapshot,
  type SessionMembership,
  type SyncChannelSnapshot,
} from '../utils/firebaseSync';
import {
  buildQrPairUri,
  buildWebLoginQrUri,
  generateQrLoginSessionId,
  parseQrPairPayload,
  type QrLinkedSession,
} from '../utils/qrAuth';
import { copyTextToClipboard } from '../utils/compat';
import { APK_TEMPLATE_VERSION_NAME } from '../utils/githubRelease';
import type { CloudSyncStatus } from './AutoClickView';
import { QrCanvas } from './QrCanvas';
import { SessionMembersCard } from './SessionMembersCard';

interface AccountSyncViewProps {
  authUser: User | null;
  qrSession: QrLinkedSession | null;
  syncChannelId: string;
  apkRepo: string;
  cloudSyncStatus: CloudSyncStatus;
  lastSyncedAt: number | null;
  cloudSyncError: string | null;
  profile: AutoClickProfile;
  runnerConfig: RunnerConfig;
  productCount: number;
  totalSteps: number;
  onSignInGoogle: () => Promise<void>;
  onSignInEmailPassword: (email: string, password: string) => Promise<void>;
  onSignUpEmailPassword: (email: string, password: string) => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onQrLoginSuccess: (
    session: QrLinkedSession,
    snapshot: SyncChannelSnapshot
  ) => void;
  onSignOutQrSession: () => void | Promise<void>;
  onSyncNow: () => void;
  onRotateSyncChannel: () => Promise<void>;
  onGoToAutoClick: () => void;
  onGoToRunner: () => void;
  onShowWelcome: () => void;
  ownChannelId: string;
  ownerSecret: string;
  activeSharedSession: SessionMembership | null;
  ownedMembers: SessionMembership[];
  sharedSessions: SessionMembership[];
  liveProgress: CheckProgressSnapshot | null;
  onJoinSharedSession: (membership: SessionMembership) => Promise<void>;
  onSwitchToOwnSession: () => void;
  onLeaveSharedSession: (membership: SessionMembership) => Promise<void>;
}

type AuthTab = 'qr' | 'password';

const QR_LOGIN_TTL_SEC = 180;

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return 'Chưa đồng bộ';
  return new Date(ts).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email hoặc mật khẩu không chính xác.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Email này đã được đăng ký. Hãy chuyển sang chế độ Đăng nhập.';
  }
  if (code === 'auth/weak-password') {
    return 'Mật khẩu phải có ít nhất 6 ký tự.';
  }
  if (code === 'auth/invalid-email') {
    return 'Địa chỉ email không đúng định dạng.';
  }
  if (
    code === 'auth/operation-not-allowed' ||
    msg.includes('OPERATION_NOT_ALLOWED')
  ) {
    return 'Chưa bật phương thức Email/Mật khẩu trên Firebase Console (Authentication → Sign-in method → Email/Password → Enable).';
  }
  if (code === 'auth/too-many-requests') {
    return 'Thử quá nhiều lần. Vui lòng đợi một lát rồi thử lại.';
  }
  return msg || 'Đăng nhập không thành công. Vui lòng thử lại.';
}

export function AccountSyncView({
  authUser,
  qrSession,
  syncChannelId,
  apkRepo,
  cloudSyncStatus,
  lastSyncedAt,
  cloudSyncError,
  profile,
  runnerConfig,
  productCount,
  totalSteps,
  onSignInGoogle,
  onSignInEmailPassword,
  onSignUpEmailPassword,
  onSignOutGoogle,
  onQrLoginSuccess,
  onSignOutQrSession,
  onSyncNow,
  onRotateSyncChannel,
  onGoToAutoClick,
  onGoToRunner,
  onShowWelcome,
  ownChannelId,
  ownerSecret,
  activeSharedSession,
  ownedMembers,
  sharedSessions,
  liveProgress,
  onJoinSharedSession,
  onSwitchToOwnSession,
  onLeaveSharedSession,
}: AccountSyncViewProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('qr');
  const [passwordMode, setPasswordMode] = useState<'login' | 'register'>(
    'login'
  );
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [submittingPassword, setSubmittingPassword] = useState(false);

  const [loginSessionId, setLoginSessionId] = useState<string>(
    generateQrLoginSessionId
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(QR_LOGIN_TTL_SEC);
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [copiedChannel, setCopiedChannel] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [showAccountPairQr, setShowAccountPairQr] = useState(false);

  const handledSessionRef = useRef<string | null>(null);

  const accountPairQrUri = useMemo(() => {
    const ch = (
      authUser ? ownChannelId : qrSession?.channelId || syncChannelId
    ).trim();
    if (!ch) return '';
    const label = authUser
      ? authUser.displayName || authUser.email || 'Tài khoản QRBatch'
      : qrSession?.accountLabel || 'Tài khoản QRBatch';
    return buildQrPairUri({
      channelId: ch,
      apkRepo,
      accountLabel: label,
      ownerSecret: ownerSecret || undefined,
    });
  }, [authUser, qrSession, ownChannelId, syncChannelId, apkRepo, ownerSecret]);

  const effectiveIntervalMs = profile.syncWithQr
    ? runnerConfig.intervalMs
    : Math.max(200, profile.customIntervalMs);

  const effectiveTotalClicks = profile.syncWithQr
    ? Math.max(1, totalSteps)
    : Math.max(1, profile.customTotalClicks);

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

  const isWaitingForMobileScan =
    activeTab === 'qr' && !authUser && !qrSession && secondsLeft > 0;

  const handleRefreshLoginQr = useCallback(() => {
    handledSessionRef.current = null;
    setLoginSessionId(generateQrLoginSessionId());
    setSecondsLeft(QR_LOGIN_TTL_SEC);
    setErrorMsg(null);
    setStatusMsg(null);
  }, []);

  useEffect(() => {
    if (!isWaitingForMobileScan) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isWaitingForMobileScan]);

  useEffect(() => {
    if (!isWaitingForMobileScan) return;

    const unsub = subscribeQrLoginSession(
      loginSessionId,
      (approval) => {
        if (handledSessionRef.current === approval.sessionId) return;
        handledSessionRef.current = approval.sessionId;
        setVerifying(true);
        setErrorMsg(null);
        setStatusMsg(
          `App Mobile (${approval.accountLabel}) đã xác nhận! Đang đồng bộ dữ liệu...`
        );

        void fetchSyncChannelOnce(approval.channelId)
          .then((snapshot) => {
            if (!snapshot) {
              handledSessionRef.current = null;
              setErrorMsg(
                'Không tìm thấy dữ liệu kênh đồng bộ trên Firebase. Hãy mở App Mobile và bấm đồng bộ.'
              );
              setStatusMsg(null);
              setVerifying(false);
              return;
            }
            const session: QrLinkedSession = {
              channelId: approval.channelId,
              sessionId: approval.sessionId,
              ownerSecret: approval.ownerSecret,
              accountLabel: approval.accountLabel,
              apkRepo: approval.apkRepo || snapshot.apkRepo,
              linkedAt: Date.now(),
            };
            onQrLoginSuccess(session, snapshot);
            setStatusMsg(null);
            setVerifying(false);
          })
          .catch((err) => {
            handledSessionRef.current = null;
            setErrorMsg(
              err instanceof Error
                ? err.message
                : 'Không thể tải dữ liệu sau khi xác nhận QR.'
            );
            setStatusMsg(null);
            setVerifying(false);
          });
      },
      (err) => {
        setErrorMsg(err.message);
      }
    );

    return () => unsub();
  }, [isWaitingForMobileScan, loginSessionId, onQrLoginSuccess]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = emailInput.trim();
    const password = passwordInput;

    if (!email || !email.includes('@')) {
      setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (passwordMode === 'register' && password !== confirmPasswordInput) {
      setErrorMsg('Mật khẩu nhập lại không khớp.');
      return;
    }

    setSubmittingPassword(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (passwordMode === 'register') {
        await onSignUpEmailPassword(email, password);
      } else {
        await onSignInEmailPassword(email, password);
      }
      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmittingPassword(false);
    }
  };

  const verifyManualChannel = useCallback(
    async (rawText: string) => {
      const parsed = parseQrPairPayload(rawText);
      if (!parsed) {
        setErrorMsg(
          'Mã kênh không hợp lệ. Vui lòng nhập đúng mã kênh qrb_...'
        );
        return;
      }

      setVerifying(true);
      setErrorMsg(null);
      setStatusMsg('Đang xác thực mã kênh với Firebase...');

      try {
        const snapshot = await fetchSyncChannelOnce(parsed.channelId);
        if (!snapshot) {
          setErrorMsg(
            'Không tìm thấy mã kênh này trên Firebase. Hãy đảm bảo tài khoản gốc đã bấm đồng bộ dữ liệu.'
          );
          setStatusMsg(null);
          return;
        }
        const session: QrLinkedSession = {
          channelId: parsed.channelId,
          ownerSecret: parsed.ownerSecret,
          accountLabel:
            parsed.accountLabel || `Mobile (${parsed.channelId.slice(0, 10)})`,
          apkRepo: parsed.apkRepo || snapshot.apkRepo,
          linkedAt: Date.now(),
        };
        onQrLoginSuccess(session, snapshot);
        setStatusMsg(null);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Không thể kết nối Firebase để xác thực.'
        );
        setStatusMsg(null);
      } finally {
        setVerifying(false);
      }
    },
    [onQrLoginSuccess]
  );

  const handleCopyChannel = async () => {
    const ok = await copyTextToClipboard(syncChannelId);
    if (ok) {
      setCopiedChannel(true);
      window.setTimeout(() => setCopiedChannel(false), 1800);
    }
  };

  const handleCopyJson = async () => {
    const ok = await copyTextToClipboard(syncJsonString);
    if (ok) {
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    }
  };

  const webLoginQrUri = buildWebLoginQrUri(loginSessionId);
  const authProviderLabel = authUser
    ? authUser.providerData.some((p) => p.providerId === 'google.com')
      ? 'Google'
      : 'Email & Mật khẩu'
    : qrSession
      ? 'Quét QR từ App Mobile'
      : 'Chưa đăng nhập';

  const syncStatusLabel =
    cloudSyncStatus === 'error'
      ? 'Lỗi đồng bộ'
      : cloudSyncStatus === 'syncing'
        ? 'Đang đồng bộ...'
        : lastSyncedAt
          ? 'Đã đồng bộ'
          : 'Chưa đồng bộ';

  return (
    <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
      {/* Stitch Centered Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#131b2e] dark:text-[#f1f5f9]">
            Tài khoản & Đồng bộ
          </h1>
          <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-1">
            Đăng nhập bằng Google, Email/Mật khẩu hoặc quét mã QR từ ứng dụng Android v{APK_TEMPLATE_VERSION_NAME} để đồng bộ dữ liệu hai chiều qua Firebase.
          </p>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 text-xs">
          <button
            type="button"
            onClick={onShowWelcome}
            className="min-h-[36px] inline-flex items-center font-medium text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xem lại giới thiệu
          </button>
          <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#2a364f]">·</span>
          <button
            type="button"
            onClick={onGoToAutoClick}
            className="min-h-[36px] inline-flex items-center gap-1 font-semibold text-[#004ac6] dark:text-[#60a5fa] hover:text-[#00174b] dark:hover:text-[#93c5fd] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Auto Click APK</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Stitch Balanced 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* Left Column (6 cols): Authentication / Active Session Card */}
        <section className="lg:col-span-6 bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#c3c6d7] dark:border-[#2a364f]">
            <h2 className="font-display text-[15px] font-bold text-[#131b2e] dark:text-[#f1f5f9]">
              {authUser
                ? 'Phiên tài khoản Firebase'
                : qrSession
                  ? 'Phiên đăng nhập qua QR Mobile'
                  : 'Đăng nhập QRBatch'}
            </h2>
            <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5">
              Phương thức hiện tại:{' '}
              <strong className="text-[#131b2e] dark:text-[#f1f5f9]">{authProviderLabel}</strong>
            </p>
          </div>

          {authUser ? (
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              {/* Real Profile Identity */}
              <div className="flex items-center gap-3.5">
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-[#c3c6d7] dark:border-[#2a364f] shrink-0"
                  />
                ) : (
                  <span className="w-12 h-12 rounded-full bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] font-display text-lg font-bold flex items-center justify-center uppercase shrink-0">
                    {(authUser.displayName || authUser.email || 'U').slice(0, 1)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="font-display text-base font-bold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                    {authUser.displayName || authUser.email || 'Tài khoản QRBatch'}
                  </p>
                  {authUser.email && (
                    <p className="text-xs font-mono text-[#434655] dark:text-[#b6c2d9] truncate">
                      {authUser.email}
                    </p>
                  )}
                </div>
              </div>

              {/* 3-Column Workspace Data Summary */}
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                <div className="p-2.5 sm:p-3 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                  <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">Sản phẩm</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#131b2e] dark:text-[#f1f5f9] mt-0.5">
                    {productCount} mã
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                  <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">Tổng chạm</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#004ac6] dark:text-[#60a5fa] mt-0.5">
                    {effectiveTotalClicks} lượt
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                  <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">Chu kỳ QR</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#131b2e] dark:text-[#f1f5f9] mt-0.5">
                    {(effectiveIntervalMs / 1000).toFixed(1)}s
                  </div>
                </div>
              </div>

              <div className="p-3.5 sm:p-4 bg-[#faf8ff] dark:bg-[#172033]/75 border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-[#434655] dark:text-[#b6c2d9] leading-relaxed">
                    <strong className="text-[#131b2e] dark:text-[#f1f5f9]">
                      Mã QR đăng nhập App điện thoại
                    </strong>{' '}
                    — quét trên Android / iPhone để đăng nhập đầy đủ tương đương Email &amp; Mật khẩu.
                  </div>
                  {accountPairQrUri && (
                    <button
                      type="button"
                      onClick={() => setShowAccountPairQr((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#004ac6] dark:text-[#60a5fa] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>{showAccountPairQr ? 'Ẩn mã QR' : 'Hiện mã QR'}</span>
                    </button>
                  )}
                </div>
                {showAccountPairQr && accountPairQrUri && (
                  <div className="flex flex-col items-center gap-2 pt-2 border-t border-[#c3c6d7]/60 dark:border-[#2a364f]">
                    <div className="p-2.5 bg-white border border-[#c3c6d7] dark:border-[#334155] rounded-xl shadow-xs">
                      <QrCanvas
                        value={accountPairQrUri}
                        size={172}
                        errorCorrectionLevel="M"
                      />
                    </div>
                    <p className="text-[11px] text-[#434655] dark:text-[#94a3b8] text-center">
                      Chỉ chia sẻ mã QR này cho thiết bị của chính bạn (có toàn quyền như đăng nhập bằng mật khẩu).
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onGoToRunner}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  <span>Mở Trình chạy QR</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOutGoogle()}
                  className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 text-xs font-semibold text-[#ba1a1a] dark:text-[#fca5a5] bg-white dark:bg-[#172033] border border-[#ba1a1a]/30 dark:border-[#f87171]/35 hover:bg-[#ffdad6]/40 dark:hover:bg-[#3b1518] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          ) : qrSession ? (
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div className="flex items-center gap-3.5">
                <span className="w-12 h-12 rounded-full bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] font-display text-lg font-bold flex items-center justify-center uppercase shrink-0">
                  {(qrSession.accountLabel || 'Q').slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-display text-base font-bold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                      {qrSession.accountLabel}
                    </p>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#6cf8bb]/35 dark:bg-[#0d2b22] text-[#005236] dark:text-[#6ee7b7] rounded-full shrink-0">
                      <QrCode className="w-3 h-3" />
                      QR
                    </span>
                  </div>
                  <p className="text-xs font-mono text-[#434655] dark:text-[#b6c2d9] truncate mt-0.5">
                    Kênh: {qrSession.channelId}
                  </p>
                </div>
              </div>

              {/* 3-Column Workspace Data Summary (identical to Email/Google login) */}
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                <div className="p-2.5 sm:p-3 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                  <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">Sản phẩm</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#131b2e] dark:text-[#f1f5f9] mt-0.5">
                    {productCount} mã
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                  <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">Tổng chạm</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#004ac6] dark:text-[#60a5fa] mt-0.5">
                    {effectiveTotalClicks} lượt
                  </div>
                </div>
                <div className="p-2.5 sm:p-3 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                  <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">Chu kỳ QR</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#131b2e] dark:text-[#f1f5f9] mt-0.5">
                    {(effectiveIntervalMs / 1000).toFixed(1)}s
                  </div>
                </div>
              </div>

              <div className="p-3.5 sm:p-4 bg-[#faf8ff] dark:bg-[#172033]/75 border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl space-y-3">
                <p className="text-xs text-[#434655] dark:text-[#b6c2d9] leading-relaxed">
                  Phiên đăng nhập QR tương đương đầy đủ với đăng nhập Email &amp; Mật khẩu: đồng bộ hai chiều bảng sản phẩm, nhịp chạy QR, điểm chạm, cấu hình APK và toàn quyền quản lý tab <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Phiên kiểm</strong>.
                </p>
                {accountPairQrUri && (
                  <div className="pt-2 border-t border-[#c3c6d7]/60 dark:border-[#2a364f] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
                        Mã QR đăng nhập App điện thoại khác
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAccountPairQr((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#004ac6] dark:text-[#60a5fa] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>{showAccountPairQr ? 'Ẩn mã QR' : 'Hiện mã QR'}</span>
                      </button>
                    </div>
                    {showAccountPairQr && (
                      <div className="flex flex-col items-center gap-2">
                        <div className="p-2.5 bg-white border border-[#c3c6d7] dark:border-[#334155] rounded-xl shadow-xs">
                          <QrCanvas
                            value={accountPairQrUri}
                            size={172}
                            errorCorrectionLevel="M"
                          />
                        </div>
                        <p className="text-[11px] text-[#434655] dark:text-[#94a3b8] text-center">
                          Quét bằng Android / iPhone để đăng nhập đầy đủ vào tài khoản này.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onGoToRunner}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-4 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  <span>Mở Trình chạy QR</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      await onSignOutQrSession();
                      handleRefreshLoginQr();
                    })();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-9 px-3.5 text-xs font-semibold text-[#ba1a1a] dark:text-[#fca5a5] bg-white dark:bg-[#172033] border border-[#ba1a1a]/30 dark:border-[#f87171]/35 hover:bg-[#ffdad6]/40 dark:hover:bg-[#3b1518] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              {/* Primary Google OAuth Button (Stitch Style) */}
              <button
                type="button"
                onClick={() => void onSignInGoogle()}
                className="w-full h-11 sm:h-10 inline-flex items-center justify-center gap-2.5 px-4 text-sm font-semibold text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#172033] hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg transition-colors shadow-xs cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>Tiếp tục với Google</span>
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-[#c3c6d7] dark:border-[#2a364f]" />
                <span className="px-3 text-[11px] font-medium text-[#737686] dark:text-[#8494b2] uppercase tracking-wider">
                  Hoặc chọn phương thức khác
                </span>
                <div className="flex-1 border-t border-[#c3c6d7] dark:border-[#2a364f]" />
              </div>

              {/* Clean 2-Tab Switcher: Mobile QR vs Email/Password */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#eaedff] dark:bg-[#172033] rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('qr');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'qr'
                      ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white shadow-xs'
                      : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">Quét QR Mobile</span>
                  <span className="hidden sm:inline">Quét QR App Mobile</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('password');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'password'
                      ? 'bg-white dark:bg-[#2563eb] text-[#004ac6] dark:text-white shadow-xs'
                      : 'text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>Email & Mật khẩu</span>
                </button>
              </div>

              {/* TAB 1: MOBILE APP QR */}
              {activeTab === 'qr' && (
                <div className="space-y-4">
                  <div className="p-4 bg-[#f2f3ff]/70 dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl flex flex-col items-center text-center gap-3.5">
                    <div className="relative p-3 bg-white border border-[#c3c6d7] dark:border-[#334155] rounded-xl shadow-xs">
                      <div
                        className={
                          secondsLeft === 0 ? 'opacity-20 blur-[2px]' : ''
                        }
                      >
                        <QrCanvas
                          value={webLoginQrUri}
                          size={188}
                          errorCorrectionLevel="M"
                        />
                      </div>

                      {secondsLeft === 0 && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3">
                          <span className="text-xs font-bold text-[#131b2e] bg-white/95 px-2.5 py-1 rounded border border-[#c3c6d7]">
                            Mã QR đã hết hạn
                          </span>
                          <button
                            type="button"
                            onClick={handleRefreshLoginQr}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] rounded-lg cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Tạo mã mới</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-center gap-3 text-xs text-[#434655] dark:text-[#b6c2d9]">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#131b2e] dark:text-[#f1f5f9] font-semibold">
                        <Clock className="w-3.5 h-3.5 text-[#004ac6] dark:text-[#60a5fa]" />
                        {secondsLeft > 0
                          ? `Hiệu lực ${formatCountdown(secondsLeft)}`
                          : 'Đã hết hạn'}
                      </span>
                      <span aria-hidden="true" className="text-[#c3c6d7] dark:text-[#2a364f]">·</span>
                      <button
                        type="button"
                        onClick={handleRefreshLoginQr}
                        className="inline-flex items-center gap-1 text-[#004ac6] dark:text-[#60a5fa] hover:text-[#00174b] dark:hover:text-[#93c5fd] font-semibold cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Làm mới</span>
                      </button>
                    </div>

                    <ol className="w-full text-left space-y-1.5 text-xs text-[#434655] dark:text-[#b6c2d9] bg-white dark:bg-[#111827] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-lg p-3">
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa] shrink-0">
                          1.
                        </span>
                        <span>
                          Mở app <strong className="text-[#131b2e] dark:text-[#f1f5f9]">QRBatch Auto Click</strong> đã đăng nhập → mục <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Tài khoản & Đồng bộ</strong>.
                        </span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa] shrink-0">
                          2.
                        </span>
                        <span>
                          Chọn <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Quét QR đăng nhập cho Web</strong> và quét mã trên.
                        </span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-[#004ac6] dark:text-[#60a5fa] shrink-0">
                          3.
                        </span>
                        <span>
                          Bấm <strong className="text-[#131b2e] dark:text-[#f1f5f9]">Xác nhận</strong> — Web tự đăng nhập và đồng bộ tức thì.
                        </span>
                      </li>
                    </ol>
                  </div>

                  {/* Manual Channel ID Fallback */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowManualFallback((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#434655] dark:text-[#b6c2d9] hover:text-[#131b2e] dark:hover:text-[#f1f5f9] cursor-pointer"
                    >
                      {showManualFallback ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      <span>Hoặc nhập mã kênh đồng bộ thủ công (qrb_...)</span>
                    </button>

                    {showManualFallback && (
                      <div className="flex gap-2 mt-2">
                        <input
                          type="text"
                          value={manualInput}
                          onChange={(e) => setManualInput(e.target.value)}
                          placeholder="qrb_..."
                          className="flex-1 min-w-0 h-10 sm:h-9 px-3 text-base sm:text-xs font-mono bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                        />
                        <button
                          type="button"
                          disabled={verifying || !manualInput.trim()}
                          onClick={() => void verifyManualChannel(manualInput)}
                          className="px-3.5 h-10 sm:h-9 text-xs font-semibold text-white bg-[#131b2e] dark:bg-[#2563eb] hover:bg-[#283044] dark:hover:bg-[#3b82f6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {verifying ? 'Đang kiểm tra...' : 'Kết nối'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: EMAIL & PASSWORD */}
              {activeTab === 'password' && (
                <form
                  onSubmit={(e) => void handlePasswordSubmit(e)}
                  className="space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                      {passwordMode === 'login'
                        ? 'Đăng nhập bằng Email'
                        : 'Tạo tài khoản mới'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setPasswordMode((m) =>
                          m === 'login' ? 'register' : 'login'
                        );
                        setErrorMsg(null);
                      }}
                      className="text-xs font-semibold text-[#004ac6] dark:text-[#60a5fa] hover:text-[#00174b] dark:hover:text-[#93c5fd] whitespace-nowrap cursor-pointer"
                    >
                      {passwordMode === 'login'
                        ? 'Chưa có tài khoản? Đăng ký'
                        : 'Đã có tài khoản? Đăng nhập'}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="page-auth-email"
                      className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9]"
                    >
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#737686] dark:text-[#8494b2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="page-auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="ten@example.com"
                        className="w-full h-11 sm:h-10 pl-9 pr-3 text-base sm:text-sm bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="page-auth-password"
                      className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9]"
                    >
                      Mật khẩu
                    </label>
                    <input
                      id="page-auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={
                        passwordMode === 'login'
                          ? 'current-password'
                          : 'new-password'
                      }
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Ít nhất 6 ký tự"
                      className="w-full h-11 sm:h-10 px-3 text-base sm:text-sm bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                    />
                  </div>

                  {passwordMode === 'register' && (
                    <div className="space-y-1">
                      <label
                        htmlFor="page-auth-password-confirm"
                        className="block text-xs font-medium text-[#434655] dark:text-[#b6c2d9]"
                      >
                        Nhập lại mật khẩu
                      </label>
                      <input
                        id="page-auth-password-confirm"
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPasswordInput}
                        onChange={(e) => setConfirmPasswordInput(e.target.value)}
                        placeholder="Nhập lại mật khẩu"
                        className="w-full h-11 sm:h-10 px-3 text-base sm:text-sm bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingPassword}
                    className="w-full h-11 sm:h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-xs"
                  >
                    {submittingPassword ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    <span>
                      {submittingPassword
                        ? 'Đang xử lý...'
                        : passwordMode === 'login'
                          ? 'Đăng nhập'
                          : 'Đăng ký tài khoản'}
                    </span>
                  </button>
                </form>
              )}

              {errorMsg && (
                <p className="text-xs text-[#93000a] dark:text-[#fca5a5] bg-[#ffdad6]/70 dark:bg-[#3b1518] border border-[#ba1a1a]/30 dark:border-[#f87171]/35 rounded-lg px-3 py-2.5 leading-relaxed">
                  {errorMsg}
                </p>
              )}
              {statusMsg && !errorMsg && (
                <p className="text-xs text-[#003ea8] dark:text-[#93c5fd] bg-[#dbe1ff]/65 dark:bg-[#1e3258]/70 border border-[#004ac6]/25 dark:border-[#60a5fa]/30 rounded-lg px-3 py-2.5">
                  {statusMsg}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Right Column (6 cols): Sync Status, Channel ID & Offline Fallback */}
        <section className="lg:col-span-6 bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] divide-y divide-[#c3c6d7]/80 dark:divide-[#2a364f] overflow-hidden">
          {/* 1. Sync Status & Channel Box */}
          <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] flex items-center justify-center shrink-0">
                  <Cloud className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-[15px] font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                    Trạng thái đồng bộ Firebase
                  </h2>
                  <p className="text-xs text-[#434655] dark:text-[#b6c2d9]">
                    Tự động đồng bộ bảng sản phẩm & điểm chạm với App Android
                  </p>
                </div>
              </div>

              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 ${
                  cloudSyncStatus === 'error'
                    ? 'bg-[#ffdad6] dark:bg-[#3b1518] text-[#93000a] dark:text-[#fca5a5]'
                    : cloudSyncStatus === 'syncing'
                      ? 'bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd]'
                      : lastSyncedAt
                        ? 'bg-[#6cf8bb]/35 dark:bg-[#0d2b22] text-[#005236] dark:text-[#6ee7b7]'
                        : 'bg-[#f2f3ff] dark:bg-[#172033] text-[#434655] dark:text-[#b6c2d9]'
                }`}
              >
                {syncStatusLabel}
              </span>
            </div>

            {cloudSyncError && (
              <p className="text-xs text-[#93000a] dark:text-[#fca5a5] bg-[#ffdad6]/70 dark:bg-[#3b1518] border border-[#ba1a1a]/30 dark:border-[#f87171]/35 rounded-lg px-3 py-2">
                {cloudSyncError}
              </p>
            )}

            {/* Sync Channel ID Panel */}
            <div className="p-3.5 sm:p-4 bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <span className="font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
                  Mã kênh đồng bộ (Sync Channel ID)
                </span>
                <span className="text-[11px] font-mono text-[#737686] dark:text-[#8494b2]">
                  Firestore Realtime
                </span>
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 min-w-0 px-3 py-2.5 sm:py-2 bg-white dark:bg-[#0b1120] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg font-mono text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                  {syncChannelId}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyChannel()}
                  className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3 text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Sao chép mã kênh"
                >
                  {copiedChannel ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#006c49] dark:text-[#6ee7b7]" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Chép</span>
                    </>
                  )}
                </button>
                {authUser && (
                  <button
                    type="button"
                    onClick={() => void onRotateSyncChannel()}
                    className="h-10 w-10 sm:h-9 sm:w-9 inline-flex items-center justify-center text-[#434655] dark:text-[#b6c2d9] bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:text-[#131b2e] dark:hover:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors shrink-0 cursor-pointer"
                    title="Tạo mã kênh mới để ngắt các thiết bị cũ"
                    aria-label="Đổi mã kênh đồng bộ"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* 2-Column Real Metadata Tiles */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="p-3 sm:p-3.5 bg-[#faf8ff] dark:bg-[#172033]/75 border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">
                  Lần đồng bộ gần nhất
                </div>
                <div className="font-mono text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9] tabular-nums mt-1">
                  {formatSyncTime(lastSyncedAt)}
                </div>
              </div>
              <div className="p-3 sm:p-3.5 bg-[#faf8ff] dark:bg-[#172033]/75 border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl">
                <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">
                  Dữ liệu đang đồng bộ
                </div>
                <div className="font-mono text-sm font-bold text-[#004ac6] dark:text-[#60a5fa] tabular-nums mt-1">
                  {productCount} mã · {effectiveTotalClicks} lượt
                </div>
              </div>
            </div>

            {(authUser || Boolean(qrSession?.sessionId)) && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={cloudSyncStatus === 'syncing'}
                  onClick={onSyncNow}
                  className="flex-1 h-10 sm:h-9 inline-flex items-center justify-center gap-2 px-4 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer shadow-xs"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      cloudSyncStatus === 'syncing' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Đồng bộ ngay lên Firebase</span>
                </button>
              </div>
            )}
          </div>

          {/* 2. Offline Fallback JSON Sync */}
          <div className="p-4 sm:p-6 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
            <div className="shrink-0 p-2 bg-white border border-[#c3c6d7] dark:border-[#334155] rounded-xl">
              <QrCanvas
                value={syncJsonString}
                size={96}
                errorCorrectionLevel="M"
                showFrameGuides={false}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5 w-full">
              <div>
                <h3 className="font-display text-sm font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Đồng bộ dự phòng (JSON ngoại tuyến)
                </h3>
                <p className="text-xs text-[#434655] dark:text-[#b6c2d9] mt-0.5 leading-relaxed">
                  Sao chép hoặc tải file JSON cấu hình khi cần dán thủ công vào ứng dụng Android.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-8.5 px-3.5 sm:px-3 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedJson ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#006c49] dark:text-[#6ee7b7]" />
                      <span>Đã chép JSON</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Chép JSON</span>
                    </>
                  )}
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
                  className="inline-flex items-center justify-center gap-1.5 h-10 sm:h-8.5 px-3.5 sm:px-3 text-xs font-medium text-[#131b2e] dark:text-[#f1f5f9] bg-white dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg hover:bg-[#f2f3ff] dark:hover:bg-[#1f2a40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#434655] dark:text-[#b6c2d9]" />
                  <span>Tải JSON</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3. APK Release Channel Link */}
          <div className="px-4 sm:px-6 py-3.5 bg-[#f2f3ff]/55 dark:bg-[#172033]/75 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex items-center gap-2 text-xs text-[#434655] dark:text-[#b6c2d9] min-w-0">
              <Smartphone className="w-4 h-4 text-[#004ac6] dark:text-[#60a5fa] shrink-0" />
              <span className="truncate">
                Kho APK:{' '}
                <code className="font-mono font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
                  github.com/{apkRepo || 'chưa gắn repo'}
                </code>
              </span>
            </div>

            <button
              type="button"
              onClick={onGoToAutoClick}
              className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-auto px-3 py-1.5 text-xs font-semibold text-[#003ea8] dark:text-[#93c5fd] bg-[#dbe1ff]/65 dark:bg-[#1e3258] hover:bg-[#dbe1ff] dark:hover:bg-[#274070] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Tải APK v{APK_TEMPLATE_VERSION_NAME}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Account-Based Session Members & Shared Sessions */}
      {authUser && (
        <SessionMembersCard
          authUser={authUser}
          ownChannelId={ownChannelId}
          apkRepo={apkRepo}
          activeSharedSession={activeSharedSession}
          ownedMembers={ownedMembers}
          sharedSessions={sharedSessions}
          liveProgress={liveProgress}
          onJoinSharedSession={onJoinSharedSession}
          onSwitchToOwnSession={onSwitchToOwnSession}
          onLeaveSharedSession={onLeaveSharedSession}
          onResumeInRunner={onGoToRunner}
        />
      )}
    </div>
  );
}
