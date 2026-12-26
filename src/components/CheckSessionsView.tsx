import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  Lock,
  Play,
  Plus,
  QrCode,
  Radio,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { QrCanvas } from './QrCanvas';
import type {
  CheckSessionRecord,
  SessionMembership,
} from '../utils/firebaseSync';
import { buildSessionJoinQrUri } from '../utils/qrAuth';

export interface VisibleCheckSession extends CheckSessionRecord {
  isOwner: boolean;
}

interface CheckSessionsViewProps {
  ownChannelId: string;
  sessions: VisibleCheckSession[];
  ownedMembers: SessionMembership[];
  ownerLabel: string;
  canCreateSessions: boolean;
  totalSteps: number;
  completedSteps: number;
  isSignedIn: boolean;
  onCreateSession: (
    name: string,
    description: string,
    allowedEmails: string[]
  ) => Promise<void>;
  onAddMemberToSession: (
    session: VisibleCheckSession,
    email: string
  ) => Promise<void>;
  onRemoveMemberFromSession: (
    session: VisibleCheckSession,
    email: string
  ) => Promise<void>;
  onEndSession: (session: VisibleCheckSession) => Promise<void>;
  onDeleteSession: (session: VisibleCheckSession) => Promise<void>;
  onOpenRunner: (session: VisibleCheckSession) => void;
  onOpenAccountMembers: () => void;
}

type SessionFilter = 'all' | 'active' | 'completed';

function formatTimestamp(ms: number | null): string {
  if (!ms) return 'Vừa xong';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(ms));
  } catch {
    return 'Vừa xong';
  }
}

function sourceBadgeLabel(source: CheckSessionRecord['createdBySource']): string {
  if (source === 'android') return 'Android';
  if (source === 'ios') return 'iOS';
  return 'Web';
}

export const CheckSessionsView: React.FC<CheckSessionsViewProps> = ({
  ownChannelId,
  sessions,
  ownedMembers,
  ownerLabel,
  canCreateSessions,
  totalSteps,
  completedSteps,
  isSignedIn,
  onCreateSession,
  onAddMemberToSession,
  onRemoveMemberFromSession,
  onEndSession,
  onDeleteSession,
  onOpenRunner,
  onOpenAccountMembers,
}) => {
  const [filter, setFilter] = useState<SessionFilter>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [selectedMemberEmails, setSelectedMemberEmails] = useState<string[]>([]);
  const [extraEmailsInput, setExtraEmailsInput] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [addingMemberSessionId, setAddingMemberSessionId] = useState<
    string | null
  >(null);
  const [addMemberEmailInput, setAddMemberEmailInput] = useState('');
  const [addMemberError, setAddMemberError] = useState<string | null>(null);
  const [qrModalSession, setQrModalSession] =
    useState<VisibleCheckSession | null>(null);

  const activeCount = useMemo(
    () => sessions.filter((s) => s.status === 'active').length,
    [sessions]
  );
  const completedCount = useMemo(
    () => sessions.filter((s) => s.status === 'completed').length,
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    if (filter === 'active') {
      return sessions.filter((s) => s.status === 'active');
    }
    if (filter === 'completed') {
      return sessions.filter((s) => s.status === 'completed');
    }
    return sessions;
  }, [sessions, filter]);

  const toggleSelectMemberEmail = (email: string) => {
    const normalized = email.trim().toLowerCase();
    setSelectedMemberEmails((prev) =>
      prev.includes(normalized)
        ? prev.filter((item) => item !== normalized)
        : [...prev, normalized]
    );
  };

  const handleSubmitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    if (!cleanName) {
      setCreateError('Vui lòng nhập tên phiên kiểm.');
      return;
    }
    const extraEmails = extraEmailsInput
      .split(/[,;\s]+/)
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.includes('@'));
    const combinedEmails = Array.from(
      new Set([...selectedMemberEmails, ...extraEmails])
    );

    setCreateError(null);
    setIsCreating(true);
    try {
      await onCreateSession(cleanName, descInput.trim(), combinedEmails);
      setNameInput('');
      setDescInput('');
      setSelectedMemberEmails([]);
      setExtraEmailsInput('');
      setShowCreateForm(false);
      setFilter('active');
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Không thể tạo phiên kiểm lúc này.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleSubmitAddMember = async (
    e: React.FormEvent,
    session: VisibleCheckSession
  ) => {
    e.preventDefault();
    const normalized = addMemberEmailInput.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      setAddMemberError('Vui lòng nhập đúng email tài khoản cần thêm.');
      return;
    }
    setAddMemberError(null);
    setBusySessionId(session.id);
    try {
      await onAddMemberToSession(session, normalized);
      setAddMemberEmailInput('');
      setAddingMemberSessionId(null);
    } catch (err) {
      setAddMemberError(
        err instanceof Error ? err.message : 'Không thể thêm thành viên.'
      );
    } finally {
      setBusySessionId(null);
    }
  };

  const handleRemoveMember = async (
    session: VisibleCheckSession,
    email: string
  ) => {
    setBusySessionId(session.id);
    try {
      await onRemoveMemberFromSession(session, email);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleEnd = async (session: VisibleCheckSession) => {
    if (!session.isOwner) return;
    setBusySessionId(session.id);
    try {
      await onEndSession(session);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleDelete = async (session: VisibleCheckSession) => {
    if (!session.isOwner) return;
    setBusySessionId(session.id);
    try {
      await onDeleteSession(session);
    } finally {
      setBusySessionId(null);
    }
  };

  const qrPayload = useMemo(() => {
    if (!qrModalSession || !qrModalSession.isOwner) return '';
    return buildSessionJoinQrUri({
      channelId: qrModalSession.channelId,
      sessionId: qrModalSession.id,
      sessionName: qrModalSession.name,
      ownerName: ownerLabel || qrModalSession.createdByLabel,
    });
  }, [qrModalSession, ownerLabel]);

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#eef2ff] dark:bg-[#1e293b] text-[#004ac6] dark:text-[#60a5fa] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-[18px] sm:text-[20px] font-bold text-[#131b2e] dark:text-[#f1f5f9] tracking-tight">
              Phiên kiểm hàng
            </h1>
            <p className="text-[13px] text-[#434655] dark:text-[#94a3b8] mt-0.5">
              Chỉ người mở phiên và thành viên được thêm mới nhìn thấy phiên kiểm. Chỉ người mở mới có quyền kết thúc phiên.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={onOpenAccountMembers}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] bg-[#f8f9ff] hover:bg-[#eef1ff] dark:bg-[#172033] dark:hover:bg-[#1f2a40] text-[#131b2e] dark:text-[#e2e8f0] text-[12.5px] font-semibold transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4" />
            Thành viên ({ownedMembers.length + 1})
          </button>
          <button
            type="button"
            disabled={!isSignedIn || !canCreateSessions || !ownChannelId}
            onClick={() => {
              setCreateError(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#004ac6] hover:bg-[#003ea8] disabled:opacity-50 text-white text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tạo phiên kiểm
          </button>
        </div>
      </div>

      {!isSignedIn && (
        <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3 text-[13px] text-amber-900 dark:text-amber-200">
          Vui lòng đăng nhập tài khoản (Google, Email/Mật khẩu hoặc quét mã QR) để tạo phiên kiểm riêng tư và xem các phiên kiểm của bạn.
        </div>
      )}

      {/* Inline Create Check Session Form */}
      {showCreateForm && isSignedIn && canCreateSessions && (
        <form
          onSubmit={handleSubmitCreate}
          className="bg-white dark:bg-[#111827] border-2 border-[#004ac6]/30 dark:border-[#60a5fa]/35 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-bold text-[#131b2e] dark:text-[#f1f5f9]">
              Tạo phiên kiểm mới (riêng tư cho bạn)
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="p-1 rounded-lg text-[#434655] hover:bg-[#f2f3ff] dark:text-[#94a3b8] dark:hover:bg-[#1f2937] cursor-pointer"
              aria-label="Đóng biểu mẫu tạo phiên"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="session-name-input"
                className="block text-[12px] font-semibold text-[#131b2e] dark:text-[#e2e8f0] mb-1"
              >
                Tên phiên kiểm <span className="text-rose-500">*</span>
              </label>
              <input
                id="session-name-input"
                type="text"
                maxLength={80}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="VD: Kiểm kho sáng 11/12 - Kệ A"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] bg-[#f8f9ff] dark:bg-[#0f172a] text-[13.5px] text-[#131b2e] dark:text-[#f1f5f9] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/40"
                autoFocus
              />
            </div>

            <div>
              <label
                htmlFor="session-desc-input"
                className="block text-[12px] font-semibold text-[#131b2e] dark:text-[#e2e8f0] mb-1"
              >
                Mô tả (không bắt buộc)
              </label>
              <input
                id="session-desc-input"
                type="text"
                maxLength={300}
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                placeholder="VD: Ca 1, kiểm lô hàng mới nhập..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] bg-[#f8f9ff] dark:bg-[#0f172a] text-[13.5px] text-[#131b2e] dark:text-[#f1f5f9] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/40"
              />
            </div>
          </div>

          {/* Optional explicit member selection */}
          <div className="rounded-xl border border-[#d9dff2] dark:border-[#2a364f] bg-[#f8f9ff] dark:bg-[#0f172a]/70 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#131b2e] dark:text-[#e2e8f0]">
              <Lock className="w-3.5 h-3.5 text-[#004ac6] dark:text-[#60a5fa]" />
              <span>Thành viên được phép xem phiên này (tùy chọn)</span>
            </div>
            <p className="text-[11.5px] text-[#434655] dark:text-[#94a3b8]">
              Mặc định chỉ mình bạn nhìn thấy phiên này. Chọn hoặc nhập email tài khoản để cho phép thành viên cùng xem và kiểm.
            </p>

            {ownedMembers.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-0.5">
                {ownedMembers.map((member) => {
                  const email = member.memberEmail.trim().toLowerCase();
                  const checked = selectedMemberEmails.includes(email);
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => toggleSelectMemberEmail(email)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium border transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#004ac6] text-white border-[#004ac6]'
                          : 'bg-white dark:bg-[#172033] text-[#131b2e] dark:text-[#e2e8f0] border-[#c3c6d7] dark:border-[#2a364f] hover:border-[#004ac6]'
                      }`}
                    >
                      <span>{member.memberName || email.split('@')[0]}</span>
                      <span className="opacity-75 text-[11px]">({email})</span>
                    </button>
                  );
                })}
              </div>
            )}

            <input
              type="text"
              value={extraEmailsInput}
              onChange={(e) => setExtraEmailsInput(e.target.value)}
              placeholder="Nhập email thành viên cần thêm (cách nhau dấu phẩy, tùy chọn)..."
              className="w-full px-3 py-2 rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-white dark:bg-[#111827] text-[12.5px] text-[#131b2e] dark:text-[#f1f5f9] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/40"
            />
          </div>

          {createError && (
            <p className="text-[12.5px] font-medium text-rose-600 dark:text-rose-400">
              {createError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[12px] text-[#434655] dark:text-[#94a3b8]">
              Danh sách hiện tại: <strong>{totalSteps}</strong> lượt mã · Chỉ bạn có thể kết thúc phiên này.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3.5 py-2 rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] text-[13px] font-medium text-[#434655] dark:text-[#cbd5e1] hover:bg-[#f2f3ff] dark:hover:bg-[#1e293b] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isCreating}
                className="px-4 py-2 rounded-xl bg-[#004ac6] hover:bg-[#003ea8] disabled:opacity-50 text-white text-[13px] font-semibold cursor-pointer"
              >
                {isCreating ? 'Đang tạo...' : 'Bắt đầu phiên kiểm'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'Tất cả', count: sessions.length },
            { id: 'active', label: 'Đang kiểm', count: activeCount },
            { id: 'completed', label: 'Đã kết thúc', count: completedCount },
          ] as const
        ).map((tab) => {
          const isActive = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[13px] font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#004ac6] text-white'
                  : 'bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] text-[#434655] dark:text-[#cbd5e1] hover:bg-[#f2f3ff] dark:hover:bg-[#172033]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[11.5px] px-1.5 py-0.5 rounded-md font-bold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-[#eef1ff] dark:bg-[#1e293b] text-[#131b2e] dark:text-[#e2e8f0]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Session List */}
      {filteredSessions.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-dashed border-[#c3c6d7] dark:border-[#2a364f] rounded-2xl p-8 text-center">
          <ClipboardList className="w-10 h-10 mx-auto text-[#8b95b3] dark:text-[#64748b] mb-2.5" />
          <p className="text-[15px] font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
            {filter === 'active'
              ? 'Chưa có phiên nào đang kiểm'
              : filter === 'completed'
                ? 'Chưa có phiên kiểm nào kết thúc'
                : 'Chưa có phiên kiểm nào bạn mở hoặc được thêm vào'}
          </p>
          <p className="text-[13px] text-[#434655] dark:text-[#94a3b8] mt-1">
            Nhấn &ldquo;Tạo phiên kiểm&rdquo; để mở phiên riêng tư của bạn, hoặc chờ chủ phiên thêm email của bạn vào phiên kiểm.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredSessions.map((session) => {
            const isActive = session.status === 'active';
            const displayTotal =
              isActive &&
              session.isOwner &&
              session.totalSteps === 0 &&
              totalSteps > 0
                ? totalSteps
                : session.totalSteps;
            const displayDone =
              isActive &&
              session.isOwner &&
              completedSteps > session.completedSteps
                ? Math.min(completedSteps, Math.max(displayTotal, completedSteps))
                : session.completedSteps;
            const pct =
              displayTotal > 0
                ? Math.min(100, Math.round((displayDone / displayTotal) * 100))
                : isActive
                  ? 0
                  : 100;
            const isBusy = busySessionId === session.id;
            const isAddingMember = addingMemberSessionId === session.id;

            return (
              <div
                key={`${session.channelId}:${session.id}`}
                className={`bg-white dark:bg-[#111827] rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isActive
                    ? 'border-[#004ac6]/35 dark:border-[#60a5fa]/40 shadow-sm'
                    : 'border-[#c3c6d7] dark:border-[#2a364f] opacity-90'
                }`}
              >
                <div className="space-y-3">
                  {/* Title + Ownership + Status */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-[16px] font-bold text-[#131b2e] dark:text-[#f1f5f9] truncate">
                          {session.name}
                        </h3>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#eef1ff] dark:bg-[#1e293b] text-[#434655] dark:text-[#cbd5e1]">
                          {sourceBadgeLabel(session.createdBySource)}
                        </span>
                        {session.isOwner ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#004ac6]/10 dark:bg-[#60a5fa]/15 text-[#004ac6] dark:text-[#93c5fd]">
                            <ShieldCheck className="w-3 h-3" />
                            Người mở
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                            <Users className="w-3 h-3" />
                            Thành viên được thêm
                          </span>
                        )}
                      </div>
                      {session.description && (
                        <p className="text-[13px] text-[#434655] dark:text-[#94a3b8] mt-1 whitespace-pre-wrap break-words">
                          {session.description}
                        </p>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-bold shrink-0 ${
                        isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/50'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {isActive ? (
                        <Radio className="w-3.5 h-3.5 animate-pulse" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {isActive ? 'Đang kiểm' : 'Đã kết thúc'}
                    </span>
                  </div>

                  {/* Metadata Row */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#434655] dark:text-[#94a3b8]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Tạo: {formatTimestamp(session.createdAtMs)}
                    </span>
                    {!isActive && session.endedAtMs && (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Kết thúc: {formatTimestamp(session.endedAtMs)}
                      </span>
                    )}
                    <span>Người mở: {session.createdByLabel}</span>
                  </div>

                  {/* Progress Bar */}
                  {displayTotal > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-medium text-[#434655] dark:text-[#94a3b8]">
                          Tiến độ kiểm
                        </span>
                        <span className="font-mono font-semibold text-[#131b2e] dark:text-[#f1f5f9]">
                          {displayDone}/{displayTotal} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#e6eaf7] dark:bg-[#1e293b] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isActive
                              ? 'bg-[#004ac6] dark:bg-[#60a5fa]'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Members List */}
                  <div className="pt-2 border-t border-[#e5e8f4] dark:border-[#1f2a40] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#434655] dark:text-[#94a3b8]">
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          Thành viên trong phiên ({session.members.length})
                        </span>
                      </div>
                      {session.isOwner && isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setAddMemberError(null);
                            setAddMemberEmailInput('');
                            setAddingMemberSessionId((prev) =>
                              prev === session.id ? null : session.id
                            );
                          }}
                          className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#004ac6] dark:text-[#60a5fa] hover:underline cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Thêm thành viên
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {session.members.map((member, idx) => (
                        <span
                          key={`${member}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f2f4ff] dark:bg-[#172033] border border-[#d9dff2] dark:border-[#2a364f] text-[12px] font-medium text-[#131b2e] dark:text-[#e2e8f0]"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#004ac6] dark:bg-[#60a5fa]" />
                          {member}
                          {idx === 0 && (
                            <span className="text-[10.5px] text-[#434655] dark:text-[#94a3b8]">
                              (Chủ)
                            </span>
                          )}
                        </span>
                      ))}
                    </div>

                    {/* Explicitly added emails visible to opener */}
                    {session.isOwner && session.allowedEmails.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-medium text-[#434655] dark:text-[#94a3b8]">
                          Tài khoản được xem:
                        </span>
                        {session.allowedEmails.map((email) => (
                          <span
                            key={email}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/50 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
                          >
                            {email}
                            {isActive && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleRemoveMember(session, email)}
                                title="Gỡ quyền xem của tài khoản này"
                                className="hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Inline Add Member Email Form (Opener only) */}
                    {session.isOwner && isActive && isAddingMember && (
                      <form
                        onSubmit={(e) => void handleSubmitAddMember(e, session)}
                        className="pt-1.5 space-y-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="email"
                            value={addMemberEmailInput}
                            onChange={(e) =>
                              setAddMemberEmailInput(e.target.value)
                            }
                            placeholder="email.thanhvien@gmail.com"
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[#c3c6d7] dark:border-[#2a364f] bg-[#f8f9ff] dark:bg-[#0f172a] text-[12.5px] text-[#131b2e] dark:text-[#f1f5f9] focus:outline-none focus:ring-2 focus:ring-[#004ac6]/40"
                            autoFocus
                          />
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="px-3 py-1.5 rounded-lg bg-[#004ac6] hover:bg-[#003ea8] disabled:opacity-50 text-white text-[12px] font-semibold cursor-pointer shrink-0"
                          >
                            Thêm
                          </button>
                        </div>
                        {addMemberError && (
                          <p className="text-[11.5px] text-rose-600 dark:text-rose-400">
                            {addMemberError}
                          </p>
                        )}
                      </form>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e5e8f4] dark:border-[#1f2a40]">
                  <div className="flex flex-wrap items-center gap-2">
                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenRunner(session)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#004ac6] hover:bg-[#003ea8] text-white text-[12.5px] font-semibold cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Kiểm ngay
                        </button>
                        {session.isOwner ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setQrModalSession(session)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#c3c6d7] dark:border-[#2a364f] bg-[#f8f9ff] hover:bg-[#eef1ff] dark:bg-[#172033] dark:hover:bg-[#1f2a40] text-[#131b2e] dark:text-[#e2e8f0] text-[12.5px] font-semibold cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              QR mời kiểm
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleEnd(session)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-[12.5px] font-semibold disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Kết thúc phiên
                            </button>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-[#434655] dark:text-[#94a3b8]">
                            <Lock className="w-3 h-3" />
                            Chỉ người mở mới có thể kết thúc phiên
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {session.isOwner && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(session)}
                      title="Xóa phiên kiểm này"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[12px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Xóa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* QR Invite Modal (Opener only, scoped to this exact sessionId) */}
      {qrModalSession && qrPayload && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQrModalSession(null)}
        >
          <div
            className="bg-white dark:bg-[#111827] border border-[#c3c6d7] dark:border-[#2a364f] rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-[16px] font-bold text-[#131b2e] dark:text-[#f1f5f9]">
                  QR tham gia phiên kiểm
                </h3>
                <p className="text-[12.5px] text-[#434655] dark:text-[#94a3b8] mt-0.5">
                  {qrModalSession.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrModalSession(null)}
                className="p-1 rounded-lg text-[#434655] hover:bg-[#f2f3ff] dark:text-[#94a3b8] dark:hover:bg-[#1f2937] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center justify-center bg-white rounded-xl p-4 border border-[#e5e8f4]">
              <QrCanvas
                value={qrPayload}
                size={210}
                errorCorrectionLevel="M"
              />
            </div>

            <p className="text-[12px] text-[#434655] dark:text-[#94a3b8] text-center">
              Thành viên quét mã này trên app Android hoặc iPhone sẽ chỉ nhìn thấy đúng phiên <strong>{qrModalSession.name}</strong> và không thể kết thúc phiên thay bạn.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
