import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  LogOut,
  Smartphone,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/compat';
import type { CloudSyncStatus } from './AutoClickView';

interface MobileGoogleAuthScreenProps {
  authUser: User | null;
  authReady: boolean;
  cloudHydrated: boolean;
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncError: string | null;
  syncChannelId: string;
  ownerSecret?: string;
  apkRepo: string;
  onSignInGoogle: () => void | Promise<void>;
  onSignOutGoogle: () => void | Promise<void>;
  onSyncNow: () => void | Promise<void>;
  onExitMobileAuth: () => void;
}

export function MobileGoogleAuthScreen({
  authUser,
  authReady,
  cloudHydrated,
  cloudSyncStatus,
  cloudSyncError,
  syncChannelId,
  ownerSecret,
  apkRepo,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncNow,
  onExitMobileAuth,
}: MobileGoogleAuthScreenProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [copiedChannel, setCopiedChannel] = useState(false);
  const [channelReady, setChannelReady] = useState(false);
  const hasEnsuredSyncRef = useRef<string>('');
  const hasAutoLaunchedRef = useRef<string>('');

  const deepLinkUrl = useMemo(() => {
    if (!authUser || !syncChannelId) return '';
    const params = new URLSearchParams();
    params.set('c', syncChannelId);
    if (apkRepo && apkRepo.includes('/')) {
      params.set('r', apkRepo);
    }
    const label = (authUser.email || authUser.displayName || 'Google').slice(
      0,
      80
    );
    params.set('n', label);
    if (ownerSecret && ownerSecret.trim().startsWith('own_')) {
      params.set('k', ownerSecret.trim());
    }
    params.set('provider', 'google');
    return `qrbatch://pair?${params.toString()}`;
  }, [authUser, syncChannelId, ownerSecret, apkRepo]);

  // Ensure Firestore syncChannel exists before bouncing back to Android
  useEffect(() => {
    if (!authUser) {
      hasEnsuredSyncRef.current = '';
      hasAutoLaunchedRef.current = '';
      setChannelReady(false);
      return;
    }
    if (!cloudHydrated) return;

    const key = `${authUser.uid}:${syncChannelId}`;
    if (hasEnsuredSyncRef.current === key) return;
    hasEnsuredSyncRef.current = key;

    let cancelled = false;
    void (async () => {
      try {
        await onSyncNow();
      } finally {
        if (!cancelled) {
          setChannelReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUser, cloudHydrated, syncChannelId, onSyncNow]);

  // Automatically trigger deep-link return into Android APK once synced
  useEffect(() => {
    if (!channelReady || !deepLinkUrl) return;
    if (hasAutoLaunchedRef.current === deepLinkUrl) return;
    hasAutoLaunchedRef.current = deepLinkUrl;

    const timer = window.setTimeout(() => {
      window.location.href = deepLinkUrl;
    }, 350);
    return () => window.clearTimeout(timer);
  }, [channelReady, deepLinkUrl]);

  const handleGoogleClick = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Không thể đăng nhập Google. Vui lòng thử lại.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyChannel = async () => {
    const ok = await copyTextToClipboard(syncChannelId);
    if (ok) {
      setCopiedChannel(true);
      window.setTimeout(() => setCopiedChannel(false), 1800);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-5">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-blue-400">
              QRBatch Auto Click
            </p>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Đăng nhập bằng Google
            </h1>
          </div>
        </div>

        {!authReady ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
            <span>Đang kiểm tra phiên đăng nhập...</span>
          </div>
        ) : !authUser ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              Đăng nhập tài khoản Google để tự động liên kết và đồng bộ dữ liệu
              Firebase trực tiếp về ứng dụng <strong>QRBatch Auto Click</strong>{' '}
              trên điện thoại.
            </p>

            {authError && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-800/70 text-xs text-red-200">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleClick()}
              className="w-full h-12 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-semibold text-sm flex items-center justify-center gap-3 transition-colors cursor-pointer"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              ) : (
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>
                {signingIn ? 'Đang mở Google...' : 'Tiếp tục với Google'}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-800/70 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Đã xác thực tài khoản Google</span>
              </div>
              <p className="text-sm font-bold text-white break-all">
                {authUser.email || authUser.displayName}
              </p>
              <p className="text-xs font-mono text-emerald-300/80">
                {channelReady && cloudSyncStatus !== 'syncing'
                  ? `Kênh Firebase sẵn sàng: ${syncChannelId}`
                  : 'Đang chuẩn bị kênh đồng bộ Firebase...'}
              </p>
            </div>

            {cloudSyncError && (
              <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-700/70 text-xs text-amber-200">
                {cloudSyncError}
              </div>
            )}

            <a
              href={deepLinkUrl || '#'}
              aria-disabled={!channelReady}
              onClick={(e) => {
                if (!channelReady || !deepLinkUrl) e.preventDefault();
              }}
              className={`w-full h-12 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
                channelReady
                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                  : 'bg-slate-800 text-slate-400 pointer-events-none'
              }`}
            >
              {channelReady ? (
                <>
                  <ExternalLink className="w-4 h-4" />
                  <span>Mở lại app QRBatch Auto Click</span>
                </>
              ) : (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang đồng bộ dữ liệu...</span>
                </>
              )}
            </a>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyChannel()}
                className="flex-1 h-10 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedChannel ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Đã chép mã kênh</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Chép mã kênh dự phòng</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void onSignOutGoogle()}
                className="h-10 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đổi tài khoản</span>
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>Sau khi đăng nhập sẽ tự quay về app</span>
          <button
            type="button"
            onClick={onExitMobileAuth}
            className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
          >
            Mở bản Web
          </button>
        </div>
      </div>
    </div>
  );
}
