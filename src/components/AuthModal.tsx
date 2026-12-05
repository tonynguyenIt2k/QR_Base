import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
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
import { copyTextToClipboard } from '../utils/compat';
import { QrCanvas } from './QrCanvas';

interface AuthModalProps {
  authUser: User | null;
  qrSession: QrLinkedSession | null;
  syncChannelId: string;
  apkRepo: string;
  onClose: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignInEmailPassword: (email: string, password: string) => Promise<void>;
  onSignUpEmailPassword: (email: string, password: string) => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onRotateSyncChannel: () => Promise<void>;
  onQrLoginSuccess: (
    session: QrLinkedSession,
    snapshot: SyncChannelSnapshot
  ) => void;
  onSignOutQrSession: () => void | Promise<void>;
}

type AuthTab = 'password' | 'google' | 'qr';

const QR_LOGIN_TTL_SEC = 180;

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
    return 'Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.';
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
    return 'Quá nhiều lần thử. Vui lòng đợi một lát rồi thử lại.';
  }
  return msg || 'Đăng nhập không thành công. Vui lòng thử lại.';
}

export function AuthModal({
  authUser,
  qrSession,
  syncChannelId,
  onClose,
  onSignInGoogle,
  onSignInEmailPassword,
  onSignUpEmailPassword,
  onSignOutGoogle,
  onRotateSyncChannel,
  onQrLoginSuccess,
  onSignOutQrSession,
}: AuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>(
    authUser ? 'password' : 'qr'
  );
  const [passwordMode, setPasswordMode] = useState<'login' | 'register'>(
    'login'
  );
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [submittingPassword, setSubmittingPassword] = useState(false);

  const [copiedChannel, setCopiedChannel] = useState(false);

  // Zalo-style Web Login QR challenge state (when unauthenticated on Web)
  const [loginSessionId, setLoginSessionId] = useState<string>(
    generateQrLoginSessionId
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(QR_LOGIN_TTL_SEC);
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handledSessionRef = useRef<string | null>(null);

  const isWaitingForMobileScan =
    activeTab === 'qr' && !authUser && !qrSession && secondsLeft > 0;

  const handleRefreshLoginQr = useCallback(() => {
    handledSessionRef.current = null;
    setLoginSessionId(generateQrLoginSessionId());
    setSecondsLeft(QR_LOGIN_TTL_SEC);
    setErrorMsg(null);
    setStatusMsg(null);
  }, []);

  // Countdown timer for active Web Login QR
  useEffect(() => {
    if (!isWaitingForMobileScan) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isWaitingForMobileScan]);

  // Real-time Firestore listener waiting for the logged-in Mobile App to scan & approve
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
                'Không tìm thấy dữ liệu kênh đồng bộ trên Firebase. Hãy mở App Mobile và bấm Đồng bộ.'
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
            onClose();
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
  }, [isWaitingForMobileScan, loginSessionId, onClose, onQrLoginSuccess]);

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
      onClose();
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
        onClose();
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
    [onClose, onQrLoginSuccess]
  );

  const webLoginQrUri = buildWebLoginQrUri(loginSessionId);

  const handleCopyChannel = async () => {
    const ok = await copyTextToClipboard(syncChannelId);
    if (ok) {
      setCopiedChannel(true);
      window.setTimeout(() => setCopiedChannel(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#131b2e]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-[#c3c6d7] rounded-2xl w-full max-w-lg overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#c3c6d7] flex items-center justify-between gap-4">
          <div>
            <h2
              id="auth-modal-title"
              className="font-display text-base font-bold text-[#131b2e]"
            >
              {authUser
                ? 'Tài khoản đồng bộ QRBatch'
                : qrSession
                  ? 'Đang đăng nhập qua App Mobile'
                  : 'Đăng nhập Web QRBatch'}
            </h2>
            <p className="text-xs text-[#434655] mt-0.5">
              {authUser
                ? 'Dữ liệu bảng QR và cấu hình Auto Click đang đồng bộ trực tiếp trên Firebase.'
                : 'Chọn đăng nhập bằng Mật khẩu, Google hoặc quét mã QR từ App Mobile.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#737686] hover:text-[#131b2e] hover:bg-[#f2f3ff] rounded-lg transition-colors cursor-pointer"
            aria-label="Đóng cửa sổ đăng nhập"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto table-scroll">
          {authUser ? (
            /* Signed-in Account View (Email/Password or Google) */
            <div className="space-y-4">
              <div className="p-4 bg-[#f2f3ff] border border-[#c3c6d7] rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#131b2e] truncate">
                      {authUser.displayName || authUser.email || 'Tài khoản QRBatch'}
                    </p>
                    <p className="text-xs font-mono text-[#434655] truncate">
                      {authUser.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSignOutGoogle();
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#ba1a1a] bg-white border border-[#ba1a1a]/30 hover:bg-[#ffdad6]/40 rounded-lg transition-colors shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Đăng xuất</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-[#c3c6d7] space-y-2">
                  <p className="text-xs text-[#434655] leading-relaxed">
                    Trên điện thoại Android, mở app{' '}
                    <strong className="text-[#131b2e]">QRBatch Auto Click</strong>{' '}
                    và đăng nhập bằng{' '}
                    <strong className="text-[#131b2e]">
                      cùng tài khoản Email/Mật khẩu hoặc Google
                    </strong>{' '}
                    này để tự động đồng bộ.
                  </p>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-[#c3c6d7] rounded-lg">
                    <code className="text-xs font-mono text-[#131b2e] truncate">
                      {syncChannelId}
                    </code>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyChannel}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#131b2e] hover:bg-[#f2f3ff] rounded cursor-pointer"
                      >
                        {copiedChannel ? (
                          <>
                            <Check className="w-3 h-3 text-[#006c49]" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Chép</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRotateSyncChannel()}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#434655] hover:text-[#131b2e] hover:bg-[#f2f3ff] rounded cursor-pointer"
                        title="Tạo mã kênh đồng bộ mới"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : qrSession ? (
            /* Signed-in via Mobile QR View */
            <div className="space-y-4">
              <div className="p-4 bg-[#6cf8bb]/20 border border-[#006c49]/30 rounded-xl flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#002113] truncate">
                    {qrSession.accountLabel}
                  </p>
                  <p className="text-xs font-mono text-[#005236] truncate mt-0.5">
                    Kênh đồng bộ: {qrSession.channelId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSignOutQrSession();
                    handleRefreshLoginQr();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#002113] bg-white border border-[#006c49]/30 hover:bg-[#6cf8bb]/30 rounded-lg shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </div>
              <p className="text-xs text-[#434655] leading-relaxed">
                Phiên làm việc Web đã được xác thực từ ứng dụng{' '}
                <strong className="text-[#131b2e]">QRBatch Auto Click</strong>{' '}
                trên điện thoại và đang đồng bộ thời gian thực qua Firebase.
              </p>
            </div>
          ) : (
            /* Unauthenticated on Web: 3 Login Methods (Password | Google | Mobile QR) */
            <>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#eaedff] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('password');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'password'
                      ? 'bg-white text-[#004ac6] shadow-xs'
                      : 'text-[#434655] hover:text-[#131b2e]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>Mật khẩu</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('google');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'google'
                      ? 'bg-white text-[#004ac6] shadow-xs'
                      : 'text-[#434655] hover:text-[#131b2e]'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span>Google</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('qr');
                    setErrorMsg(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'qr'
                      ? 'bg-white text-[#004ac6] shadow-xs'
                      : 'text-[#434655] hover:text-[#131b2e]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
                  <span>Mã QR App</span>
                </button>
              </div>

              {/* TAB 1: EMAIL & PASSWORD */}
              {activeTab === 'password' && (
                <form
                  onSubmit={(e) => void handlePasswordSubmit(e)}
                  className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5"
                >
                  <div className="flex items-center justify-between">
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
                      className="text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      {passwordMode === 'login'
                        ? 'Chưa có tài khoản? Đăng ký'
                        : 'Đã có tài khoản? Đăng nhập'}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="ten@example.com"
                        className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Mật khẩu
                    </label>
                    <input
                      id="auth-password"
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
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>

                  {passwordMode === 'register' && (
                    <div className="space-y-1">
                      <label
                        htmlFor="auth-password-confirm"
                        className="block text-xs font-medium text-slate-700"
                      >
                        Nhập lại mật khẩu
                      </label>
                      <input
                        id="auth-password-confirm"
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPasswordInput}
                        onChange={(e) => setConfirmPasswordInput(e.target.value)}
                        placeholder="Nhập lại mật khẩu"
                        className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submittingPassword}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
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
                <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4 text-center">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      Đăng nhập nhanh bằng tài khoản Google
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Dùng cùng tài khoản Google trên Web và ứng dụng Android để
                      tự động đồng bộ bảng sản phẩm và cấu hình Auto Click.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      await onSignInGoogle();
                      onClose();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Tiếp tục với Google</span>
                  </button>
                </div>
              )}

              {/* TAB 3: MOBILE APP QR */}
              {activeTab === 'qr' && (
                <div className="space-y-4">
                  <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col items-center text-center gap-4">
                    <div className="relative p-3 bg-white border border-slate-200 rounded-2xl shadow-xs">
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
                          <span className="text-xs font-bold text-slate-900 bg-white/95 px-2.5 py-1 rounded-md border border-slate-200">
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
                        |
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

                    <ol className="w-full text-left space-y-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl p-3.5">
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-blue-700 shrink-0">
                          1.
                        </span>
                        <span>
                          Mở ứng dụng{' '}
                          <strong className="text-slate-900">
                            QRBatch Auto Click
                          </strong>{' '}
                          đã đăng nhập (bằng Mật khẩu hoặc Google) trên điện
                          thoại.
                        </span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-blue-700 shrink-0">
                          2.
                        </span>
                        <span>
                          Bấm{' '}
                          <strong className="text-slate-900">
                            Quét QR đăng nhập Web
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
                          — trình duyệt Web sẽ tự động đăng nhập ngay lập tức.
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
                      <span>Hoặc nhập mã kênh đồng bộ thủ công</span>
                    </button>

                    {showManualFallback && (
                      <div className="flex gap-2 mt-2.5">
                        <input
                          type="text"
                          value={manualInput}
                          onChange={(e) => setManualInput(e.target.value)}
                          placeholder="qrb_..."
                          className="flex-1 h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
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
            </>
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
      </div>
    </div>
  );
}
