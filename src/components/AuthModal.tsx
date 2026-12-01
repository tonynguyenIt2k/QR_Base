import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  LogIn,
  LogOut,
  QrCode,
  RefreshCw,
  Smartphone,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  fetchSyncChannelOnce,
  subscribeQrLoginSession,
  type SyncChannelSnapshot,
} from '../utils/firebaseSync';
import {
  buildQrPairUri,
  buildWebLoginQrUri,
  generateQrLoginSessionId,
  parseQrPairPayload,
  type QrLinkedSession,
} from '../utils/qrAuth';
import { QrCanvas } from './QrCanvas';

interface AuthModalProps {
  authUser: User | null;
  qrSession: QrLinkedSession | null;
  syncChannelId: string;
  apkRepo: string;
  onClose: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onRotateSyncChannel: () => Promise<void>;
  onQrLoginSuccess: (
    session: QrLinkedSession,
    snapshot: SyncChannelSnapshot
  ) => void;
  onSignOutQrSession: () => void;
}

type AuthTab = 'qr' | 'google';

const QR_LOGIN_TTL_SEC = 180;

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AuthModal({
  authUser,
  qrSession,
  syncChannelId,
  apkRepo,
  onClose,
  onSignInGoogle,
  onSignOutGoogle,
  onRotateSyncChannel,
  onQrLoginSuccess,
  onSignOutQrSession,
}: AuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('qr');
  const [copiedUri, setCopiedUri] = useState(false);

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
                'Không tìm thấy dữ liệu kênh đồng bộ trên Firebase. Hãy bấm Đồng bộ trên thiết bị gốc.'
              );
              setStatusMsg(null);
              setVerifying(false);
              return;
            }
            const session: QrLinkedSession = {
              channelId: approval.channelId,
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

  const verifyManualChannel = useCallback(
    async (rawText: string) => {
      const parsed = parseQrPairPayload(rawText);
      if (!parsed) {
        setErrorMsg(
          'Mã kênh không hợp lệ. Vui lòng nhập đúng mã kênh qrb_... hoặc liên kết QRBatch.'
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

  const mobilePairUri = buildQrPairUri({
    channelId: syncChannelId,
    apkRepo,
    accountLabel:
      authUser?.displayName || authUser?.email || qrSession?.accountLabel || '',
  });

  const handleCopyPairUri = async () => {
    try {
      await navigator.clipboard.writeText(mobilePairUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="auth-modal-title"
              className="text-base font-bold text-slate-900"
            >
              {authUser
                ? 'Tài khoản & Mã QR ghép nối Mobile'
                : qrSession
                  ? 'Đang đăng nhập qua App Mobile'
                  : 'Đăng nhập Web QRBatch'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {authUser
                ? 'Quét mã QR bằng điện thoại để đăng nhập app QRBatch Auto Click.'
                : 'Dùng app QRBatch đã đăng nhập trên điện thoại quét mã QR để đăng nhập Web.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Đóng cửa sổ đăng nhập"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Method Switcher */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('qr');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'qr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 text-blue-700" />
              <span>Quét mã QR (App Mobile)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('google');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                activeTab === 'google'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cloud className="w-3.5 h-3.5 text-blue-700" />
              <span>Tài khoản Google</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {activeTab === 'qr' && (
            <>
              {authUser ? (
                /* Web is signed in with Google: show Pairing QR so Mobile can log in */
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-center gap-5 p-4 bg-slate-50 border border-slate-200 rounded-xl">
                    <div className="p-2.5 bg-white border border-slate-200 rounded-xl shrink-0">
                      <QrCanvas
                        value={mobilePairUri}
                        size={168}
                        errorCorrectionLevel="M"
                      />
                    </div>
                    <div className="space-y-2 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Smartphone className="w-4 h-4 text-blue-700" />
                        <span>Ghép nối App QRBatch Auto Click</span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Mở ứng dụng <strong>QRBatch Auto Click</strong> trên điện
                        thoại → bấm <strong>Quét QR đăng nhập</strong> → quét mã
                        này để đăng nhập điện thoại. Sau đó, bạn có thể dùng điện
                        thoại quét mã QR trên bất kỳ máy tính nào khác để đăng
                        nhập Web.
                      </p>
                      <div className="text-[11px] font-mono text-slate-500 break-all pt-1">
                        {authUser.email} · {syncChannelId}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleCopyPairUri}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                    >
                      {copiedUri ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Đã chép liên kết QR</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Chép mã liên kết</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void onRotateSyncChannel()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Tạo mã kênh mới</span>
                    </button>
                  </div>
                </div>
              ) : qrSession ? (
                /* Web is currently signed in via Mobile QR */
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-emerald-900 truncate">
                        {qrSession.accountLabel}
                      </p>
                      <p className="text-xs font-mono text-emerald-700 truncate mt-0.5">
                        Kênh đồng bộ: {qrSession.channelId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSignOutQrSession();
                        handleRefreshLoginQr();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Phiên làm việc Web đã được xác thực từ ứng dụng{' '}
                    <strong>QRBatch Auto Click</strong> trên điện thoại và đang
                    đồng bộ thời gian thực qua Firebase.
                  </p>
                </div>
              ) : (
                /* Web is NOT signed in: Zalo-style Login QR Code for logged-in Mobile App to scan */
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
                          đã đăng nhập trên điện thoại.
                        </span>
                      </li>
                      <li className="flex items-baseline gap-2">
                        <span className="font-mono font-bold text-blue-700 shrink-0">
                          2.
                        </span>
                        <span>
                          Bấm nút{' '}
                          <strong className="text-slate-900">
                            Quét QR đăng nhập Web
                          </strong>{' '}
                          và đưa camera vào mã QR ở trên.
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
                          trên điện thoại — trang Web sẽ tự động đăng nhập ngay
                          lập tức.
                        </span>
                      </li>
                    </ol>
                  </div>

                  {/* Optional Manual Channel Code Fallback */}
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
                      <span>Hoặc nhập mã kênh thủ công</span>
                    </button>

                    {showManualFallback && (
                      <div className="flex gap-2 mt-2.5">
                        <input
                          type="text"
                          value={manualInput}
                          onChange={(e) => setManualInput(e.target.value)}
                          placeholder="qrb_... hoặc qrbatch://pair?c=..."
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

          {activeTab === 'google' && (
            <div className="space-y-4">
              {authUser ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {authUser.displayName || 'Tài khoản Google'}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {authUser.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await onSignOutGoogle();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Dữ liệu bảng Excel, cấu hình nhịp chạy QR và mã kênh đồng bộ
                    App Mobile đang được tự động lưu trên Firebase.
                  </p>
                </div>
              ) : (
                <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4 text-center">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      Đăng nhập nhanh bằng tài khoản Google
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Nếu đây là lần đầu sử dụng, hãy đăng nhập Google để khởi tạo
                      tài khoản và ghép nối với app Mobile. Sau đó bạn chỉ cần
                      dùng điện thoại quét QR để đăng nhập Web.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      await onSignInGoogle();
                      setActiveTab('qr');
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Tiếp tục với Google</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2.5">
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
