import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Crown,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { sendEmailVerification, type User } from 'firebase/auth';
import {
  inviteSessionMember,
  removeSessionMember,
  updateSessionMemberRole,
  type CheckProgressSnapshot,
  type SessionMemberRole,
  type SessionMembership,
} from '../utils/firebaseSync';
import { buildSessionJoinQrUri } from '../utils/qrAuth';
import { copyTextToClipboard } from '../utils/compat';
import { QrCanvas } from './QrCanvas';

interface SessionMembersCardProps {
  authUser: User | null;
  ownChannelId: string;
  apkRepo?: string;
  activeSharedSession: SessionMembership | null;
  ownedMembers: SessionMembership[];
  sharedSessions: SessionMembership[];
  liveProgress: CheckProgressSnapshot | null;
  onJoinSharedSession: (membership: SessionMembership) => Promise<void>;
  onSwitchToOwnSession: () => void;
  onLeaveSharedSession: (membership: SessionMembership) => Promise<void>;
  onResumeInRunner: () => void;
}

function formatProgressSource(source: 'web' | 'android' | 'ios'): string {
  if (source === 'android') return 'Android';
  if (source === 'ios') return 'iPhone';
  return 'Web';
}

export function SessionMembersCard({
  authUser,
  ownChannelId,
  apkRepo,
  activeSharedSession,
  ownedMembers,
  sharedSessions,
  liveProgress,
  onJoinSharedSession,
  onSwitchToOwnSession,
  onLeaveSharedSession,
  onResumeInRunner,
}: SessionMembersCardProps) {
  const [inviteEmail, setInviteEmail] = useState('');
  const [sessionName, setSessionName] = useState('Phiên kiểm chung');
  const [inviteRole, setInviteRole] = useState<SessionMemberRole>('member');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [copiedJoinUri, setCopiedJoinUri] = useState(false);

  const activeQrChannelId = activeSharedSession?.channelId || ownChannelId;
  const activeQrSessionName =
    activeSharedSession?.sessionName ||
    sessionName.trim() ||
    'Phiên kiểm chung';
  const activeQrOwnerName =
    activeSharedSession?.ownerName ||
    authUser?.displayName ||
    authUser?.email ||
    'Chủ phiên';

  const sessionJoinQrUri = useMemo(() => {
    if (!activeQrChannelId) return '';
    return buildSessionJoinQrUri({
      channelId: activeQrChannelId,
      sessionName: activeQrSessionName,
      ownerName: activeQrOwnerName,
      apkRepo,
    });
  }, [activeQrChannelId, activeQrSessionName, activeQrOwnerName, apkRepo]);

  const handleCopyJoinUri = async () => {
    if (!sessionJoinQrUri) return;
    const ok = await copyTextToClipboard(sessionJoinQrUri);
    if (ok) {
      setCopiedJoinUri(true);
      window.setTimeout(() => setCopiedJoinUri(false), 2000);
    }
  };

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser || submitting) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await inviteSessionMember({
        channelId: ownChannelId,
        ownerId: authUser.uid,
        ownerEmail: authUser.email ?? '',
        ownerName: authUser.displayName || authUser.email || 'Chủ phiên',
        sessionName: sessionName.trim() || 'Phiên kiểm chung',
        memberEmail: inviteEmail,
        role: inviteRole,
      });
      setInviteEmail('');
      setFeedback({
        type: 'success',
        text: 'Đã thêm thành viên vào phiên kiểm. Khi tài khoản đó đăng nhập, họ có thể tham gia và kiểm tiếp ngay.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể thêm thành viên vào phiên kiểm.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRole = async (member: SessionMembership) => {
    if (busyId) return;
    setBusyId(member.id);
    setFeedback(null);
    try {
      const nextRole: SessionMemberRole =
        member.role === 'editor' ? 'member' : 'editor';
      await updateSessionMemberRole(member.id, nextRole);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể cập nhật quyền thành viên.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMember = async (member: SessionMembership) => {
    if (busyId) return;
    setBusyId(member.id);
    setFeedback(null);
    try {
      await removeSessionMember(member.id);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể xóa thành viên khỏi phiên kiểm.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSendVerification = async () => {
    if (!authUser || sendingVerify) return;
    setSendingVerify(true);
    setFeedback(null);
    try {
      await sendEmailVerification(authUser);
      setFeedback({
        type: 'success',
        text: 'Đã gửi email xác minh. Sau khi bấm link trong hộp thư, hãy tải lại trang để nhận lời mời phiên kiểm.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể gửi email xác minh.',
      });
    } finally {
      setSendingVerify(false);
    }
  };

  if (!authUser) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
      {/* Left: Manage Own Session Members */}
      <section className="lg:col-span-7 bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] overflow-hidden">
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-[15px] font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  Thành viên phiên kiểm theo tài khoản
                </h2>
                <p className="text-xs text-[#434655] dark:text-[#b6c2d9]">
                  Thêm tài khoản đồng nghiệp để cùng kiểm và tiếp tục ngay tại vị trí tạm dừng
                </p>
              </div>
            </div>

            <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-md bg-[#f2f3ff] dark:bg-[#172033] text-[#004ac6] dark:text-[#60a5fa] shrink-0">
              {ownedMembers.length + 1} tài khoản
            </span>
          </div>

          {/* Invite Form */}
          <form onSubmit={(e) => void handleInviteSubmit(e)} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Nhập email tài khoản thành viên (vd: nhanvien@gmail.com)"
                className="sm:col-span-6 h-10 sm:h-9 px-3 text-base sm:text-xs bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
              />
              <select
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as SessionMemberRole)
                }
                aria-label="Quyền thành viên"
                className="sm:col-span-3 h-10 sm:h-9 px-2.5 text-sm sm:text-xs font-medium bg-[#f2f3ff] dark:bg-[#172033] border border-[#c3c6d7] dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:bg-white dark:focus:bg-[#0b1120] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
              >
                <option value="member">Thành viên kiểm</option>
                <option value="editor">Đồng chỉnh sửa</option>
              </select>
              <button
                type="submit"
                disabled={submitting || !inviteEmail.trim()}
                className="sm:col-span-3 h-10 sm:h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] dark:hover:bg-[#3b82f6] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                <span>Thêm thành viên</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="session-name-input"
                className="text-[11px] font-medium text-[#434655] dark:text-[#b6c2d9] shrink-0"
              >
                Tên phiên kiểm:
              </label>
              <input
                id="session-name-input"
                type="text"
                maxLength={80}
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="VD: Kiểm kho ca sáng"
                className="flex-1 min-w-[160px] h-8 px-2.5 text-xs bg-[#faf8ff] dark:bg-[#172033]/70 border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-lg text-[#131b2e] dark:text-[#f1f5f9] focus:outline-none focus:border-[#004ac6] dark:focus:border-[#60a5fa]"
              />
            </div>
          </form>

          {feedback && (
            <p
              className={`text-xs rounded-lg px-3 py-2 border ${
                feedback.type === 'error'
                  ? 'text-[#93000a] dark:text-[#fca5a5] bg-[#ffdad6]/70 dark:bg-[#3b1518] border-[#ba1a1a]/30 dark:border-[#f87171]/35'
                  : 'text-[#005236] dark:text-[#6ee7b7] bg-[#6cf8bb]/25 dark:bg-[#0d2b22] border-[#006c49]/25 dark:border-[#34d399]/30'
              }`}
            >
              {feedback.text}
            </p>
          )}

          {/* Member Roster */}
          <div className="divide-y divide-[#c3c6d7]/60 dark:divide-[#2a364f] border border-[#c3c6d7]/80 dark:border-[#2a364f] rounded-xl overflow-hidden bg-[#faf8ff]/70 dark:bg-[#172033]/40">
            {/* Owner row */}
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-full bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] flex items-center justify-center shrink-0">
                  <Crown className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                    {authUser.displayName || authUser.email || 'Bạn'}
                  </div>
                  <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9] truncate">
                    {authUser.email}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#dbe1ff] dark:bg-[#1e3258] text-[#003ea8] dark:text-[#93c5fd] shrink-0">
                Chủ phiên
              </span>
            </div>

            {ownedMembers.length === 0 ? (
              <div className="px-3.5 py-4 text-center text-xs text-[#737686] dark:text-[#8494b2]">
                Chưa có thành viên khác. Nhập email tài khoản Google hoặc QRBatch để mời kiểm chung.
              </div>
            ) : (
              ownedMembers.map((member) => {
                const isBusy = busyId === member.id;
                return (
                  <div
                    key={member.id}
                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#111827]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                          {member.memberName || member.memberEmail}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                            member.status === 'active'
                              ? 'bg-[#6cf8bb]/35 dark:bg-[#0d2b22] text-[#005236] dark:text-[#6ee7b7]'
                              : 'bg-[#fef3c7] dark:bg-[#451a03]/60 text-[#92400e] dark:text-[#fcd34d]'
                          }`}
                        >
                          {member.status === 'active'
                            ? 'Đã tham gia'
                            : 'Chờ tham gia'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9] truncate">
                        {member.memberEmail}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleRole(member)}
                        className="h-8 px-2 text-[11px] font-medium rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-[#f2f3ff] dark:bg-[#172033] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] disabled:opacity-50 transition-colors cursor-pointer"
                        title="Đổi quyền giữa Thành viên kiểm và Đồng chỉnh sửa"
                      >
                        {member.role === 'editor'
                          ? 'Đồng chỉnh sửa'
                          : 'Thành viên kiểm'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRemoveMember(member)}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#ba1a1a]/30 dark:border-[#f87171]/35 bg-[#ffdad6]/40 dark:bg-[#3b1518]/60 text-[#ba1a1a] dark:text-[#fca5a5] hover:bg-[#ffdad6] dark:hover:bg-[#521e23] disabled:opacity-50 transition-colors cursor-pointer"
                        title="Xóa thành viên khỏi phiên kiểm"
                        aria-label={`Xóa ${member.memberEmail}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Instant QR Code to Join Check Session on Android / iOS App */}
          {sessionJoinQrUri && (
            <div className="p-3.5 sm:p-4 rounded-xl bg-[#f2f3ff]/80 dark:bg-[#172033]/75 border border-[#c3c6d7]/90 dark:border-[#2a364f] flex flex-col sm:flex-row items-center gap-4">
              <div className="p-2.5 bg-white rounded-xl border border-[#c3c6d7] dark:border-[#334155] shadow-xs shrink-0">
                <QrCanvas
                  value={sessionJoinQrUri}
                  size={144}
                  errorCorrectionLevel="M"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#003ea8] dark:text-[#93c5fd] bg-[#dbe1ff] dark:bg-[#1e3258] px-2 py-0.5 rounded-md">
                    <QrCode className="w-3 h-3" />
                    <span>Quét QR tham gia phiên kiểm trên App</span>
                  </span>
                  {liveProgress && liveProgress.totalSteps > 0 && (
                    <span className="text-[11px] font-mono font-semibold text-[#005236] dark:text-[#6ee7b7] bg-[#6cf8bb]/35 dark:bg-[#0d2b22] px-2 py-0.5 rounded-md">
                      {liveProgress.cursorIndex}/{liveProgress.totalSteps}
                    </span>
                  )}
                </div>

                <div className="text-xs font-bold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                  {activeQrSessionName}
                </div>

                <p className="text-[11.5px] leading-relaxed text-[#434655] dark:text-[#b6c2d9]">
                  Mở app <strong className="text-[#131b2e] dark:text-[#f1f5f9]">QRBatch (Android / iPhone)</strong> → chọn{' '}
                  <strong className="text-[#004ac6] dark:text-[#60a5fa]">Quét QR tham gia phiên kiểm</strong> để nhận bảng mã và tiếp tục ngay tại vị trí tạm dừng mà không mất tài khoản cá nhân.
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyJoinUri()}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] font-semibold rounded-lg bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] text-[#131b2e] dark:text-[#f1f5f9] hover:bg-[#eaedff] dark:hover:bg-[#1f2a40] transition-colors cursor-pointer"
                  >
                    {copiedJoinUri ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#006c49] dark:text-[#6ee7b7]" />
                        <span>Đã sao chép liên kết phiên</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Chép liên kết tham gia</span>
                      </>
                    )}
                  </button>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#737686] dark:text-[#8494b2]">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Android &amp; iOS</span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Right: Shared Sessions Invited To Me + Live Progress Handoff */}
      <section className="lg:col-span-5 bg-white dark:bg-[#111827] rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] shadow-[0_1px_2px_rgba(19,27,46,0.04)] overflow-hidden flex flex-col justify-between">
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[#6cf8bb]/35 dark:bg-[#0d2b22] text-[#005236] dark:text-[#6ee7b7] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[15px] font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                Phiên kiểm được chia sẻ với bạn
              </h2>
              <p className="text-xs text-[#434655] dark:text-[#b6c2d9]">
                Chuyển vào phiên của đồng đội để nhận danh sách & kiểm tiếp
              </p>
            </div>
          </div>

          {!authUser.emailVerified && (
            <div className="p-3 rounded-xl bg-[#fef3c7]/70 dark:bg-[#451a03]/45 border border-[#d97706]/30 text-xs text-[#92400e] dark:text-[#fcd34d] space-y-2">
              <p className="leading-relaxed">
                Tài khoản email chưa xác minh. Hãy xác minh email (hoặc đăng nhập bằng Google) để tự động nhận lời mời tham gia phiên kiểm chung.
              </p>
              <button
                type="button"
                disabled={sendingVerify}
                onClick={() => void handleSendVerification()}
                className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-lg bg-[#d97706] hover:bg-[#b45309] text-white disabled:opacity-50 cursor-pointer"
              >
                <MailCheck className="w-3.5 h-3.5" />
                <span>
                  {sendingVerify ? 'Đang gửi...' : 'Gửi email xác minh'}
                </span>
              </button>
            </div>
          )}

          {activeSharedSession && (
            <div className="p-3 rounded-xl bg-[#dbe1ff]/65 dark:bg-[#1e3258]/75 border border-[#004ac6]/30 dark:border-[#60a5fa]/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#003ea8] dark:text-[#93c5fd] truncate">
                  Đang kiểm chung: {activeSharedSession.sessionName}
                </span>
                <button
                  type="button"
                  onClick={onSwitchToOwnSession}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004ac6] dark:text-[#60a5fa] hover:underline shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Về phiên cá nhân</span>
                </button>
              </div>
              <p className="text-[11px] text-[#434655] dark:text-[#b6c2d9]">
                Chủ phiên: <strong className="text-[#131b2e] dark:text-[#f1f5f9]">{activeSharedSession.ownerName}</strong> · Mã QR kết nối Mobile ở bên trên đang trỏ vào phiên chung này.
              </p>
            </div>
          )}

          {sharedSessions.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-[#c3c6d7] dark:border-[#2a364f] text-center text-xs text-[#737686] dark:text-[#8494b2]">
              Chưa có phiên kiểm nào được chia sẻ tới{' '}
              <strong className="text-[#131b2e] dark:text-[#f1f5f9]">
                {authUser.email}
              </strong>
              .
            </div>
          ) : (
            <div className="space-y-2">
              {sharedSessions.map((session) => {
                const isJoinedNow =
                  activeSharedSession?.id === session.id;
                const isBusy = busyId === session.id;
                return (
                  <div
                    key={session.id}
                    className={`p-3 rounded-xl border space-y-2 transition-colors ${
                      isJoinedNow
                        ? 'bg-[#f2f3ff] dark:bg-[#172033] border-[#2563eb] dark:border-[#60a5fa]'
                        : 'bg-[#faf8ff] dark:bg-[#172033]/50 border-[#c3c6d7]/80 dark:border-[#2a364f]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                          {session.sessionName}
                        </div>
                        <div className="text-[11px] text-[#434655] dark:text-[#b6c2d9] truncate">
                          Chủ phiên: {session.ownerName}
                          {session.ownerEmail ? ` (${session.ownerEmail})` : ''}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-[#111827] border border-[#c3c6d7]/80 dark:border-[#2a364f] text-[#434655] dark:text-[#b6c2d9] shrink-0">
                        {session.role === 'editor'
                          ? 'Đồng chỉnh sửa'
                          : 'Thành viên'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isJoinedNow ? (
                        <button
                          type="button"
                          onClick={onResumeInRunner}
                          className="flex-1 h-8 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#005236] dark:text-[#6ee7b7] bg-[#6cf8bb]/35 dark:bg-[#0d2b22] rounded-lg cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Đang mở · Sang trình kiểm</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyId(session.id);
                            try {
                              await onJoinSharedSession(session);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="flex-1 h-8 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <LogIn className="w-3.5 h-3.5" />
                          )}
                          <span>Tham gia phiên kiểm</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyId(session.id);
                          try {
                            await onLeaveSharedSession(session);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="h-8 px-2.5 text-[11px] font-medium text-[#ba1a1a] dark:text-[#fca5a5] bg-white dark:bg-[#111827] border border-[#ba1a1a]/30 dark:border-[#f87171]/35 hover:bg-[#ffdad6]/50 dark:hover:bg-[#3b1518] rounded-lg transition-colors cursor-pointer"
                      >
                        Rời
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Cross-Device Progress Summary Footer */}
        {liveProgress && liveProgress.totalSteps > 0 && (
          <div className="px-4 sm:px-6 py-3 bg-[#f2f3ff]/70 dark:bg-[#172033]/80 border-t border-[#c3c6d7]/80 dark:border-[#2a364f] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
                Tiến độ phiên hiện tại:{' '}
                <span className="font-mono text-[#004ac6] dark:text-[#60a5fa]">
                  {liveProgress.cursorIndex}/{liveProgress.totalSteps}
                </span>
              </span>
              <span className="block text-[11px] text-[#434655] dark:text-[#b6c2d9] truncate">
                {liveProgress.status === 'paused'
                  ? 'Đang tạm dừng'
                  : liveProgress.status === 'running'
                    ? 'Đang kiểm'
                    : liveProgress.status === 'completed'
                      ? 'Đã hoàn tất'
                      : 'Sẵn sàng'}{' '}
                · {formatProgressSource(liveProgress.updatedBySource)} (
                {liveProgress.updatedByLabel})
              </span>
            </div>
            <button
              type="button"
              onClick={onResumeInRunner}
              className="h-8 px-3 text-xs font-semibold text-white bg-[#2563eb] hover:bg-[#004ac6] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tiếp tục kiểm
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
