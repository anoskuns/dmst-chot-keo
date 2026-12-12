import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Play,
  Share2,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MemberRecord,
  RealtimeRoomMember,
  RealtimeRoomVote,
  RoomData,
  RoomPhase,
} from '../types/room';
import {
  buildInviteLink,
  copyToClipboard,
  shareInviteLink,
} from '../utils/calculations';

export type RealtimeSyncStatus = 'connecting' | 'live' | 'error';

interface RealtimeGroupBarProps {
  room: RoomData;
  currentMember: MemberRecord;
  realtimeMembers: RealtimeRoomMember[];
  realtimeVotes?: RealtimeRoomVote[];
  syncStatus?: RealtimeSyncStatus;
  syncError?: string | null;
  onStartSwiping?: () => void;
  onKickMember?: (memberKey: string, memberName: string) => Promise<void> | void;
}

interface DisplayMemberItem {
  key: string;
  name: string;
  photoURL: string;
  isOnline: boolean;
  isHost: boolean;
  isCurrentUser: boolean;
  swipedCount: number;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function RealtimeGroupBar({
  room,
  currentMember,
  realtimeMembers,
  realtimeVotes = [],
  syncStatus = 'connecting',
  syncError = null,
  onStartSwiping,
  onKickMember,
}: RealtimeGroupBarProps) {
  const [feedback, setFeedback] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [confirmKickTarget, setConfirmKickTarget] = useState<{
    key: string;
    name: string;
  } | null>(null);
  const [kickingKey, setKickingKey] = useState<string | null>(null);

  const totalPlaces = room.places.length;
  const phase: RoomPhase =
    room.confirmedPlan ? 'completed' : room.roomPhase || 'swiping';

  const phaseLabel =
    phase === 'waiting'
      ? 'Phòng chờ'
      : phase === 'completed'
        ? 'Đã chốt kèo'
        : 'Đang quẹt realtime';

  const phaseClasses =
    phase === 'waiting'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : phase === 'completed'
        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
        : 'bg-orange-50 text-orange-800 border-orange-200';

  // Count distinct place votes per uid directly from realtimeVotes so Undo & live swipes stay exact
  const voteCountByUid = new Map<string, Set<string>>();
  for (const v of realtimeVotes) {
    if (v.roomCode.toUpperCase() !== room.code.toUpperCase()) continue;
    let set = voteCountByUid.get(v.uid);
    if (!set) {
      set = new Set<string>();
      voteCountByUid.set(v.uid, set);
    }
    set.add(v.placeId);
  }

  // Merge realtime subcollection members with room.members for complete avatar + progress display
  const mergedMembers: DisplayMemberItem[] = (() => {
    const byUid = new Map<string, RealtimeRoomMember>();
    for (const rm of realtimeMembers) {
      byUid.set(rm.uid, rm);
    }

    const result: DisplayMemberItem[] = [];
    const seenUids = new Set<string>();

    for (const member of room.members) {
      const uid = member.userId || '';
      const rt = uid ? byUid.get(uid) : undefined;
      if (uid) seenUids.add(uid);

      const rtVoteCount = uid ? voteCountByUid.get(uid)?.size : undefined;
      const localSwiped = Object.keys(member.placeVotes).length;
      const swipedCount =
        rtVoteCount !== undefined
          ? rtVoteCount
          : rt
            ? Math.max(localSwiped, rt.swipedCount)
            : localSwiped;

      result.push({
        key: uid || member.id,
        name: rt?.displayName || member.nickname,
        photoURL: rt?.photoURL || member.photoURL || '',
        isOnline: rt ? rt.isOnline : Boolean(member.isOnline),
        isHost: room.isDemo
          ? member.isHost
          : Boolean(uid) && (uid === room.hostId || uid === room.ownerId),
        isCurrentUser:
          member.id === currentMember.id ||
          (Boolean(uid) && uid === currentMember.userId),
        swipedCount,
      });
    }

    for (const rt of realtimeMembers) {
      if (seenUids.has(rt.uid)) continue;
      const rtVoteCount = voteCountByUid.get(rt.uid)?.size;
      result.push({
        key: rt.uid,
        name: rt.displayName,
        photoURL: rt.photoURL,
        isOnline: rt.isOnline,
        isHost: rt.uid === room.hostId || rt.uid === room.ownerId,
        isCurrentUser: rt.uid === currentMember.userId,
        swipedCount: rtVoteCount !== undefined ? rtVoteCount : rt.swipedCount,
      });
    }

    return result;
  })();

  const onlineCount = mergedMembers.filter((m) => m.isOnline).length;

  const handleCopyLink = async () => {
    const res = await copyToClipboard(buildInviteLink(room.code));
    if (res.ok) {
      setCopied(true);
      setFeedback('Đã sao chép link mời phòng.');
      window.setTimeout(() => {
        setCopied(false);
        setFeedback('');
      }, 2600);
    } else {
      setFeedback(res.message);
    }
  };

  const handleShare = async () => {
    const res = await shareInviteLink({
      title: room.title,
      roomCode: room.code,
      area: room.area,
    });
    if (res.message) {
      setFeedback(res.message);
      window.setTimeout(() => setFeedback(''), 2600);
    }
  };

  const handleConfirmKick = async () => {
    if (!confirmKickTarget || !onKickMember) return;
    const { key, name } = confirmKickTarget;
    setKickingKey(key);
    try {
      await onKickMember(key, name);
      setFeedback(`Đã xóa ${name} khỏi phòng.`);
      window.setTimeout(() => setFeedback(''), 3000);
      setConfirmKickTarget(null);
    } catch {
      setFeedback(`Không thể xóa ${name} lúc này. Vui lòng thử lại.`);
    } finally {
      setKickingKey(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-4 mb-3 sm:mb-5 space-y-2.5 sm:space-y-3">
      {/* Mobile Compact 1-Line Summary Bar (Tap to expand member cards & controls) */}
      <div className="flex sm:hidden items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          className="flex-1 min-w-0 min-h-[38px] px-1.5 rounded-xl flex items-center gap-2 text-left active:bg-slate-50 transition-colors"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              syncStatus === 'live'
                ? 'bg-emerald-500 animate-pulse'
                : syncStatus === 'error'
                  ? 'bg-rose-500'
                  : 'bg-amber-500 animate-pulse'
            }`}
          />
          <span className="text-xs font-bold text-slate-900 truncate">
            {mergedMembers.length} thành viên
            {onlineCount > 0 ? ` · ${onlineCount} online` : ''}
          </span>
          <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
            #{room.code}
          </span>
          {mobileExpanded ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 ml-auto" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 ml-auto" />
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {phase === 'waiting' && currentMember.isHost && onStartSwiping && (
            <button
              type="button"
              onClick={onStartSwiping}
              className="min-h-[36px] px-2.5 py-1 rounded-xl bg-orange-600 text-white text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Bắt đầu</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Đã copy' : 'Link mời'}</span>
          </button>
        </div>
      </div>

      {/* Desktop Full Header (and Mobile Expanded Controls) */}
      <div
        className={`${
          mobileExpanded ? 'flex' : 'hidden sm:flex'
        } flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100`}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${phaseClasses}`}
          >
            {phaseLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="tabular-nums">
              {mergedMembers.length} thành viên
              {onlineCount > 0 ? ` · ${onlineCount} online` : ''}
            </span>
          </span>
          <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
            #{room.code}
          </span>
          {syncStatus === 'live' && (
            <span
              title="Đang đồng bộ realtime với Firebase Firestore"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800 whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <Wifi className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Live</span>
            </span>
          )}
          {syncStatus === 'connecting' && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              <span>Đang kết nối...</span>
            </span>
          )}
          {syncStatus === 'error' && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-800 whitespace-nowrap">
              <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Mất đồng bộ</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {phase === 'waiting' && currentMember.isHost && onStartSwiping && (
            <button
              type="button"
              onClick={onStartSwiping}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Bắt đầu quẹt</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Đã sao chép' : 'Sao chép link mời'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Chia sẻ</span>
          </button>
        </div>
      </div>

      {syncStatus === 'error' && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>
            {syncError ||
              'Không thể đồng bộ realtime với Firebase Firestore. Các thay đổi hiện chỉ lưu tạm trên máy bạn.'}
          </span>
        </div>
      )}

      {feedback && (
        <p role="status" className="text-xs font-medium text-emerald-700">
          {feedback}
        </p>
      )}

      {/* Live Member Avatars + Online Dot + Swipe Progress (Collapsed on mobile until tapped) */}
      <div
        className={`${
          mobileExpanded ? 'flex' : 'hidden sm:flex'
        } items-center gap-2 overflow-x-auto no-scrollbar pb-0.5`}
      >
        {mergedMembers.map((member) => {
          const clampedSwiped = totalPlaces > 0 ? Math.min(member.swipedCount, totalPlaces) : 0;
          const isDoneSwiping = totalPlaces > 0 && clampedSwiped >= totalPlaces;
          const progressPct =
            totalPlaces > 0 ? Math.round((clampedSwiped / totalPlaces) * 100) : 0;

          const handleConfirmKick = async () => {
    if (!confirmKickTarget || !onKickMember) return;
    const { key, name } = confirmKickTarget;
    setKickingKey(key);
    try {
      await onKickMember(key, name);
      setFeedback(`Đã xóa ${name} khỏi phòng.`);
      window.setTimeout(() => setFeedback(''), 3000);
      setConfirmKickTarget(null);
    } catch {
      setFeedback(`Không thể xóa ${name} lúc này. Vui lòng thử lại.`);
    } finally {
      setKickingKey(null);
    }
  };

  return (
            <div
              key={member.key}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 shrink-0 min-w-[168px]"
            >
              <div className="relative shrink-0">
                {member.photoURL ? (
                  <img
                    src={member.photoURL}
                    alt={member.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-700 text-[11px] font-bold flex items-center justify-center">
                    {getInitials(member.name)}
                  </div>
                )}
                <span
                  title={member.isOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                  aria-label={member.isOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                    member.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-xs font-semibold text-slate-900 truncate max-w-[115px] leading-tight">
                    {member.name}
                    {member.isCurrentUser ? ' (Bạn)' : ''}
                  </p>
                  {currentMember.isHost && !member.isHost && !member.isCurrentUser && onKickMember && (
                    <button
                      type="button"
                      disabled={kickingKey === member.key}
                      onClick={() => setConfirmKickTarget({ key: member.key, name: member.name })}
                      title={`Xóa ${member.name} khỏi phòng`}
                      aria-label={`Xóa ${member.name} khỏi phòng`}
                      className="w-6 h-6 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center shrink-0 transition-colors disabled:opacity-50"
                    >
                      {kickingKey === member.key ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserMinus className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
                {room.features.places && totalPlaces > 0 ? (
                  <div className="space-y-1">
                    <p
                      className={`text-[11px] font-mono tabular-nums leading-none ${
                        isDoneSwiping ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      đã quẹt {clampedSwiped}/{totalPlaces} địa điểm
                    </p>
                    <div className="h-1 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isDoneSwiping ? 'bg-emerald-500' : 'bg-orange-500'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 leading-none">
                    {member.isHost ? 'Chủ phòng' : 'Thành viên'}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Host Kick Confirmation Modal */}
      {confirmKickTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !kickingKey && setConfirmKickTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kick-member-title"
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 id="kick-member-title" className="text-base font-extrabold text-slate-900">
                  Xóa {confirmKickTarget.name} khỏi phòng?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Lịch rảnh, ngân sách ẩn danh và các lượt quẹt của {confirmKickTarget.name} sẽ được
                  gỡ khỏi kết quả chung ngay lập tức.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(kickingKey)}
                onClick={() => setConfirmKickTarget(null)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(kickingKey)}
                onClick={() => setConfirmKickTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(kickingKey)}
                onClick={() => void handleConfirmKick()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
              >
                {kickingKey ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserMinus className="w-4 h-4" />
                )}
                <span>Xóa khỏi phòng</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
