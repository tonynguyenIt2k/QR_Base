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
  type SyncChannelSnapshot,
} from '../utils/firebaseSync';
import {
  buildWebLoginQrUri,
  generateQrLoginSessionId,
  parseQrPairPayload,
  type QrLinkedSession,
} from '../utils/qrAuth';
import { APK_TEMPLATE_VERSION_NAME } from '../utils/githubRelease';
import type { CloudSyncStatus } from './AutoClickView';
import { QrCanvas } from './QrCanvas';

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
  onSignOutQrSession: () => void;
  onSyncNow: () => void;
  onRotateSyncChannel: () => Promise<void>;
  onGoToAutoClick: () => void;
  onGoToRunner: () => void;
  onShowWelcome: () => void;
}

type AuthTab = 'password' | 'google' | 'qr';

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

  const handledSessionRef = useRef<string | null>(null);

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
    try {
      await navigator.clipboard.writeText(syncChannelId);
      setCopiedChannel(true);
      window.setTimeout(() => setCopiedChannel(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(syncJsonString);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // Ignore clipboard failure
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

  return (
    <div className="space-y-5">
      {/* Page Title Bar */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-1">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Tài khoản & Đồng bộ Web
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Quản lý phiên đăng nhập trên Web (Mật khẩu, Google, Mã QR App) và
            đồng bộ dữ liệu trực tiếp với ứng dụng Android v{APK_TEMPLATE_VERSION_NAME}.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500">
          <button
            type="button"
            onClick={onShowWelcome}
            className="font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xem lại giới thiệu
          </button>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <button
            type="button"
            onClick={onGoToAutoClick}
            className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Đi tới Auto Click APK</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main 2-Column Single-Elevation Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Account & Sign-In */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
          <div className="px-6 py-4">
            <h2 className="text-sm font-bold text-slate-900">
              {authUser
                ? 'Thông tin tài khoản'
                : qrSession
                  ? 'Phiên đăng nhập qua App Mobile'
                  : 'Đăng nhập Web QRBatch'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
              <span>Phương thức: {authProviderLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {cloudSyncStatus === 'syncing'
                  ? 'Đang đồng bộ...'
                  : cloudSyncStatus === 'error'
                    ? 'Lỗi đồng bộ'
                    : lastSyncedAt
                      ? `Cập nhật ${formatSyncTime(lastSyncedAt)}`
                      : 'Chưa đồng bộ'}
              </span>
            </div>
          </div>

          {authUser ? (
            <>
              <div className="p-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-base font-bold text-slate-900 truncate">
                    {authUser.displayName || authUser.email || 'Tài khoản QRBatch'}
                  </p>
                  {authUser.email && (
                    <p className="text-xs font-mono text-slate-500 truncate">
                      {authUser.email}
                    </p>
                  )}
                </div>

                {/* Hairline 3-column workspace summary strip */}
                <div className="grid grid-cols-3 divide-x divide-slate-200 border-y border-slate-200 py-3">
                  <div className="pr-3">
                    <div className="text-[11px] text-slate-500">Sản phẩm</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {productCount} mã
                    </div>
                  </div>
                  <div className="px-3">
                    <div className="text-[11px] text-slate-500">Tổng chạm</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-blue-700 mt-0.5">
                      {effectiveTotalClicks} lượt
                    </div>
                  </div>
                  <div className="pl-3">
                    <div className="text-[11px] text-slate-500">Chu kỳ QR</div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {(effectiveIntervalMs / 1000).toFixed(1)}s
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={cloudSyncStatus === 'syncing'}
                    onClick={onSyncNow}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        cloudSyncStatus === 'syncing' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Đồng bộ lên Firebase</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void onSignOutGoogle()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>

              <div className="px-6 py-4 text-xs text-slate-600 leading-relaxed">
                Trên điện thoại Android, mở ứng dụng{' '}
                <strong className="text-slate-900">QRBatch Auto Click</strong>{' '}
                và đăng nhập bằng <strong>Email/Mật khẩu hoặc Google</strong>{' '}
                cùng tài khoản này. Sau khi vào app, mở tab{' '}
                <strong className="text-slate-900">Tài khoản & Đồng bộ</strong>{' '}
                để đồng bộ tức thì hoặc quét mã QR đăng nhập cho trình duyệt khác.
              </div>
            </>
          ) : qrSession ? (
            <>
              <div className="p-6 space-y-5">
                <div className="space-y-1">
                  <p className="text-base font-bold text-slate-900 truncate">
                    {qrSession.accountLabel}
                  </p>
                  <p className="text-xs font-mono text-emerald-700 truncate">
                    Kênh liên kết: {qrSession.channelId}
                  </p>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  Phiên Web này đã được xác nhận bằng camera vuông trên ứng dụng
                  Android và đang nhận dữ liệu cấu hình trực tiếp từ Firebase.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onGoToRunner}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Mở Trình chạy QR</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSignOutQrSession();
                      handleRefreshLoginQr();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Ngắt kết nối QR</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="p-6 space-y-5">
              {/* Interactive 3-Method Segmented Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('password');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'password'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span>Mật khẩu</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('google');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'google'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span>Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('qr');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'qr'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span>Mã QR App</span>
                </button>
              </div>

              {/* TAB 1: EMAIL & PASSWORD */}
              {activeTab === 'password' && (
                <form
                  onSubmit={(e) => void handlePasswordSubmit(e)}
                  className="space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {passwordMode === 'login'
                        ? 'Đăng nhập bằng Email & Mật khẩu'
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
                      className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                    >
                      {passwordMode === 'login'
                        ? 'Đăng ký mới'
                        : 'Đã có tài khoản?'}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="page-auth-email"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="page-auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="ten@example.com"
                        className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="page-auth-password"
                      className="block text-xs font-medium text-slate-700"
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
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  {passwordMode === 'register' && (
                    <div className="space-y-1">
                      <label
                        htmlFor="page-auth-password-confirm"
                        className="block text-xs font-medium text-slate-700"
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
                        className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingPassword}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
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

              {/* TAB 2: GOOGLE */}
              {activeTab === 'google' && (
                <div className="space-y-4 py-2">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-900">
                      Đăng nhập nhanh bằng tài khoản Google
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Dùng cùng tài khoản Google trên Web và ứng dụng Android để
                      tự động đồng bộ danh sách sản phẩm và cấu hình Auto Click.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onSignInGoogle()}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Tiếp tục với Google</span>
                  </button>
                </div>
              )}

              {/* TAB 3: MOBILE APP QR */}
              {activeTab === 'qr' && (
                <div className="space-y-4">
                  <div className="flex flex-col items-center text-center gap-3.5 py-1">
                    <div className="relative p-3 bg-white border border-slate-200 rounded-xl">
                      <div
                        className={
                          secondsLeft === 0 ? 'opacity-20 blur-[2px]' : ''
                        }
                      >
                        <QrCanvas
                          value={webLoginQrUri}
                          size={196}
                          errorCorrectionLevel="M"
                        />
                      </div>

                      {secondsLeft === 0 && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3">
                          <span className="text-xs font-bold text-slate-900 bg-white/95 px-2.5 py-1 rounded border border-slate-200">
                            Mã QR đã hết hạn
                          </span>
                          <button
                            type="button"
                            onClick={handleRefreshLoginQr}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Tạo mã QR mới</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-700 font-semibold">
                        <Clock className="w-3.5 h-3.5 text-blue-700" />
                        {secondsLeft > 0
                          ? `Hiệu lực ${formatCountdown(secondsLeft)}`
                          : 'Đã hết hạn'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={handleRefreshLoginQr}
                        className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-800 font-semibold cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Làm mới mã</span>
                      </button>
                    </div>

                    <ol className="w-full text-left space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-blue-700 shrink-0">
                          1.
                        </span>
                        <span>
                          Mở app{' '}
                          <strong className="text-slate-900">
                            QRBatch Auto Click
                          </strong>{' '}
                          đã đăng nhập trên điện thoại → chọn trang{' '}
                          <strong className="text-slate-900">
                            Tài khoản & Đồng bộ
                          </strong>
                          .
                        </span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-blue-700 shrink-0">
                          2.
                        </span>
                        <span>
                          Bấm{' '}
                          <strong className="text-slate-900">
                            Quét QR đăng nhập cho Web
                          </strong>{' '}
                          và đưa khung hình vuông vào mã QR ở trên.
                        </span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-blue-700 shrink-0">
                          3.
                        </span>
                        <span>
                          Bấm{' '}
                          <strong className="text-slate-900">
                            Xác nhận đăng nhập
                          </strong>{' '}
                          — Web tự đăng nhập ngay lập tức.
                        </span>
                      </li>
                    </ol>
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setShowManualFallback((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showManualFallback ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                      <span>Nhập mã kênh đồng bộ thủ công</span>
                    </button>

                    {showManualFallback && (
                      <div className="flex gap-2 mt-2.5">
                        <input
                          type="text"
                          value={manualInput}
                          onChange={(e) => setManualInput(e.target.value)}
                          placeholder="qrb_..."
                          className="flex-1 h-9 px-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          disabled={verifying || !manualInput.trim()}
                          onClick={() => void verifyManualChannel(manualInput)}
                          className="px-3.5 h-9 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {verifying ? 'Đang kiểm tra...' : 'Kết nối'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 leading-relaxed">
                  {errorMsg}
                </p>
              )}
              {statusMsg && !errorMsg && (
                <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2.5">
                  {statusMsg}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Right Column: Live Firebase Sync & Offline JSON Sync */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 divide-y divide-slate-200">
          {/* 1. Real-time Firebase Sync Channel */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Cloud className="w-4 h-4 text-blue-700 shrink-0" />
                  <span>Đồng bộ Firebase thời gian thực với App Android</span>
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Mọi thay đổi bảng sản phẩm, tốc độ chạy QR và vị trí điểm chạm
                  trên Web được đồng bộ tự động qua Firebase. Ứng dụng Android tự
                  cập nhật mỗi 4 giây hoặc khi bấm làm mới trên thanh nổi.
                </p>
              </div>
            </div>

            {cloudSyncError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {cloudSyncError}
              </p>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Mã kênh đồng bộ Firebase</span>
                <span className="font-mono tabular-nums">
                  {cloudSyncStatus === 'syncing'
                    ? 'Đang đồng bộ...'
                    : lastSyncedAt
                      ? `Đồng bộ gần nhất: ${formatSyncTime(lastSyncedAt)}`
                      : 'Chưa đồng bộ lên mây'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[200px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
                  <code className="font-mono text-xs font-semibold text-slate-900 break-all">
                    {syncChannelId}
                  </code>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyChannel()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedChannel ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>

                {authUser && (
                  <>
                    <button
                      type="button"
                      disabled={cloudSyncStatus === 'syncing'}
                      onClick={onSyncNow}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                      onClick={() => void onRotateSyncChannel()}
                      className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      title="Tạo mã kênh mới để ngắt liên kết các thiết bị cũ"
                    >
                      <span>Đổi mã kênh</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 2. Offline Fallback JSON Sync */}
          <div className="p-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="shrink-0 p-2 bg-white border border-slate-200 rounded-lg">
              <QrCanvas
                value={syncJsonString}
                size={104}
                errorCorrectionLevel="M"
                showFrameGuides={false}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Đồng bộ dự phòng bằng JSON (khi không có mạng)
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Sao chép chuỗi JSON cấu hình hiện tại rồi mở trang{' '}
                  <strong className="text-slate-900">
                    Tài khoản & Đồng bộ
                  </strong>{' '}
                  trên App Android để dán trực tiếp.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-[180px] px-2.5 py-2 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg truncate">
                  {syncJsonString}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                <button
                  type="button"
                  onClick={() =>
                    downloadAutoClickConfigJson(
                      profile,
                      effectiveIntervalMs,
                      effectiveTotalClicks
                    )
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>Tải JSON</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3. Mobile APK Connection Info */}
          <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-600 min-w-0">
              <Smartphone className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">
                Kho phát hành APK:{' '}
                <code className="font-mono font-semibold text-slate-900">
                  github.com/{apkRepo || 'chưa gắn repo'}
                </code>
              </span>
            </div>

            <button
              type="button"
              onClick={onGoToAutoClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Tải APK v{APK_TEMPLATE_VERSION_NAME}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
