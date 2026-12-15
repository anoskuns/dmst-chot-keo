import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { MemberRecord, RealtimeRoomMessage, RoomData } from '../types/room';

const QUICK_REPLIES = [
  'Chốt kèo này!',
  'Ok luôn',
  'Mấy giờ đi?',
  'Đổi quán khác nha',
];

const MAX_MESSAGE_CHARS = 400;
const SEND_TIMEOUT_MS = 12_000;
const CHAT_RATE_WINDOW_MS = 5_000;
const CHAT_MAX_MSGS_PER_WINDOW = 5;

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 639px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    setIsMobile(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  return isMobile;
}

function withTimeout<T>(promise: Promise<T> | T, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('CHAT_SEND_TIMEOUT'));
    }, timeoutMs);
    Promise.resolve(promise)
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

function formatChatSendError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (msg === 'CHAT_SEND_TIMEOUT') {
    return 'Gửi tin nhắn quá chậm do mạng yếu hoặc Firebase phản hồi chậm. Vui lòng thử lại.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Hệ thống đang quá tải nhẹ do có nhiều người nhắn cùng lúc. Vui lòng đợi vài giây rồi gửi lại.';
  }
  if (lower.includes('permission') || msg.includes('PERMISSION_DENIED')) {
    return 'Không có quyền gửi tin nhắn vào phòng này (PERMISSION_DENIED). Kiểm tra quyền phòng hoặc file firestore.rules.';
  }
  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Mất kết nối mạng. Kiểm tra kết nối rồi thử gửi lại.';
  }
  return msg || 'Không thể gửi tin nhắn lúc này. Vui lòng thử lại.';
}

interface RoomChatPopupProps {
  room: RoomData;
  currentMember: MemberRecord;
  messages: RealtimeRoomMessage[];
  open: boolean;
  unreadCount: number;
  chatError?: string | null;
  onOpen: () => void;
  onClose: () => void;
  onSendMessage: (text: string) => Promise<void> | void;
  onDeleteMessage: (messageId: string) => Promise<void> | void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMessageTime(tsMs: number): string {
  try {
    return new Date(tsMs).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function RoomChatPopup({
  room,
  currentMember,
  messages,
  open,
  unreadCount,
  chatError = null,
  onOpen,
  onClose,
  onSendMessage,
  onDeleteMessage,
}: RoomChatPopupProps) {
  const prefersReducedMotion = useReducedMotion();
  const isMobileViewport = useIsMobileViewport();
  const [draft, setDraft] = useState('');
  const [pendingSendCount, setPendingSendCount] = useState(0);
  const [localError, setLocalError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [hasNewMessagesBelow, setHasNewMessagesBelow] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const lastSeenMessageIdRef = useRef<string | null>(null);
  const recentSendTimestampsRef = useRef<number[]>([]);

  const myKey = currentMember.userId || currentMember.id;
  const hostUid = room.hostId || room.ownerId || '';
  const isExpired = room.status === 'expired';
  const onlineCount = Math.max(1, room.members.filter((m) => m.isOnline).length);
  const headerAvatars = room.members.slice(0, 3);
  const isSending = pendingSendCount > 0;
  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const lastMessageId = lastMessage?.id ?? null;

  const scrollToBottom = useCallback(
    (behavior: 'auto' | 'smooth' = 'smooth') => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const effectiveBehavior: ScrollBehavior =
        prefersReducedMotion || behavior === 'auto' ? 'auto' : 'smooth';
      container.scrollTo({ top: container.scrollHeight, behavior: effectiveBehavior });
      isNearBottomRef.current = true;
      setHasNewMessagesBelow(false);
    },
    [prefersReducedMotion]
  );

  const handleFeedScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const nearBottom = distanceFromBottom <= 90;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setHasNewMessagesBelow(false);
    }
  }, []);

  // Scroll cleanly to bottom whenever chat opens (single mounted container -> never hits hidden mobile DOM)
  useEffect(() => {
    if (!open) {
      setHasNewMessagesBelow(false);
      return;
    }
    isNearBottomRef.current = true;
    lastSeenMessageIdRef.current = lastMessageId;
    const frame = window.requestAnimationFrame(() => {
      scrollToBottom('auto');
      if (!isMobileViewport && !isExpired) {
        inputRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, isMobileViewport, isExpired, scrollToBottom]);

  // Auto-scroll when a new message arrives (always for own messages; for others when near bottom)
  useEffect(() => {
    if (!open || !lastMessageId) return;
    if (lastSeenMessageIdRef.current === lastMessageId) return;
    lastSeenMessageIdRef.current = lastMessageId;

    const isFromMe = lastMessage?.uid === myKey;
    if (isFromMe || isNearBottomRef.current) {
      const frame = window.requestAnimationFrame(() => {
        scrollToBottom('smooth');
      });
      return () => window.cancelAnimationFrame(frame);
    }

    setHasNewMessagesBelow(true);
  }, [open, lastMessageId, lastMessage?.uid, myKey, scrollToBottom]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const sendText = async (rawText: string, clearComposer = false) => {
    const clean = rawText.trim();
    if (!clean || isExpired) return;

    // Anti-spam burst guard (max 5 msgs / 5s) to protect Firestore Spark write quota
    const now = Date.now();
    recentSendTimestampsRef.current = recentSendTimestampsRef.current.filter(
      (ts) => now - ts < CHAT_RATE_WINDOW_MS
    );
    if (recentSendTimestampsRef.current.length >= CHAT_MAX_MSGS_PER_WINDOW) {
      setLocalError('Bạn đang gửi hơi nhanh — đợi 1–2 giây rồi gửi tiếp nhé!');
      return;
    }
    recentSendTimestampsRef.current.push(now);

    setLocalError('');
    if (clearComposer) {
      setDraft('');
    }
    setPendingSendCount((c) => c + 1);
    window.requestAnimationFrame(() => {
      scrollToBottom('smooth');
      if (!isMobileViewport) {
        inputRef.current?.focus();
      }
    });
    try {
      await withTimeout(onSendMessage(clean), SEND_TIMEOUT_MS);
    } catch (err) {
      setLocalError(formatChatSendError(err));
      if (clearComposer) {
        setDraft((current) => (current.trim().length === 0 ? clean : current));
      }
    } finally {
      setPendingSendCount((c) => Math.max(0, c - 1));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendText(draft, true);
  };

  const handleDelete = async (messageId: string) => {
    if (deletingId) return;
    setDeletingId(messageId);
    setLocalError('');
    try {
      await onDeleteMessage(messageId);
    } catch (err) {
      setLocalError(
        err instanceof Error && err.message ? err.message : 'Không thể xóa tin nhắn lúc này.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const renderChatBody = (isMobileSheet: boolean) => (
    <>
      {/* Clean White Header */}
      <div className="shrink-0 px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center -space-x-1.5 shrink-0">
            {headerAvatars.map((m) => (
              <div
                key={m.id}
                className="w-7 h-7 rounded-full ring-2 ring-white bg-slate-100 text-slate-700 text-[10px] font-bold flex items-center justify-center overflow-hidden border border-slate-200"
              >
                {m.photoURL ? (
                  <img
                    src={m.photoURL}
                    alt={m.nickname}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{getInitials(m.nickname)}</span>
                )}
              </div>
            ))}
          </div>

          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">Chat nhóm</p>
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>
                {room.isDemo
                  ? 'Phòng thử nghiệm'
                  : `${onlineCount}/${room.members.length} online`}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng khung chat"
          className="w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center shrink-0 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Error Banner */}
      {(localError || chatError) && (
        <div
          role="alert"
          className="shrink-0 mx-3 mt-2.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{localError || chatError}</span>
        </div>
      )}

      {/* Calm Neutral Messages Feed */}
      <div className="relative flex-1 min-h-0 flex flex-col bg-slate-50">
        <div
          ref={scrollContainerRef}
          onScroll={handleFeedScroll}
          className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-2.5"
        >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8 space-y-2">
            <div className="w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-400 flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-700">Chưa có tin nhắn</p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              const isMine = msg.uid === myKey;
              const isSenderHost = Boolean(hostUid && msg.uid === hostUid);
              const canDelete = isMine || currentMember.isHost;

              return (
                <motion.div
                  key={msg.id}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMine && (
                    <div className="shrink-0 mb-1">
                      {msg.photoURL ? (
                        <img
                          src={msg.photoURL}
                          alt={msg.displayName}
                          referrerPolicy="no-referrer"
                          className="w-7 h-7 rounded-full object-cover border border-slate-200"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center">
                          {getInitials(msg.displayName)}
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    className={`group max-w-[78%] flex flex-col ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    {!isMine && (
                      <p className="text-[11px] font-semibold text-slate-500 px-1 mb-0.5 flex items-center gap-1">
                        <span className="truncate max-w-[140px]">{msg.displayName}</span>
                        {isSenderHost && (
                          <span className="px-1.5 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold">
                            Host
                          </span>
                        )}
                      </p>
                    )}

                    <div
                      className={`flex items-center gap-1 ${
                        isMine ? 'flex-row-reverse' : 'flex-row'
                      }`}
                    >
                      <div
                        className={`px-3.5 py-2 rounded-2xl text-[13.5px] leading-snug break-words whitespace-pre-wrap ${
                          isMine
                            ? 'bg-orange-600 text-white rounded-br-sm'
                            : 'bg-white text-slate-900 border border-slate-200 rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          disabled={deletingId === msg.id}
                          onClick={() => void handleDelete(msg.id)}
                          title="Xóa tin nhắn"
                          aria-label="Xóa tin nhắn"
                          className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 disabled:opacity-40"
                        >
                          {deletingId === msg.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    <span className="text-[10px] font-mono text-slate-400 px-1 mt-0.5 tabular-nums">
                      {formatMessageTime(msg.createdAtMs)}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
        </div>

        {hasNewMessagesBelow && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 h-8 px-3 rounded-full bg-slate-900/90 hover:bg-slate-900 text-white text-xs font-semibold shadow-md inline-flex items-center gap-1.5 transition-all active:scale-95"
          >
            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tin nhắn mới</span>
          </button>
        )}
      </div>

      {/* Simple Neutral Quick Replies */}
      {!isExpired && (
        <div className="shrink-0 px-3 pt-2 pb-1.5 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {QUICK_REPLIES.map((reply) => (
            <button
              key={reply}
              type="button"
              disabled={isExpired}
              onClick={() => void sendText(reply, false)}
              className="min-h-[30px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-medium whitespace-nowrap shrink-0 active:scale-[0.97] transition-all disabled:opacity-50"
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {/* Clean Input Composer (never disabled while sending so focus stays seamless) */}
      <form
        onSubmit={handleSubmit}
        className={`shrink-0 px-3 pt-2 bg-white border-t border-slate-100 flex items-center gap-2 ${
          isMobileSheet ? 'pb-safe' : 'pb-3'
        }`}
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          disabled={isExpired}
          maxLength={MAX_MESSAGE_CHARS}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={isExpired ? 'Phòng đã hết hạn' : 'Nhập tin nhắn...'}
          className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/15 disabled:opacity-60 transition-colors"
        />
        <button
          type="submit"
          disabled={isExpired || !draft.trim()}
          aria-label="Gửi tin nhắn"
          className="min-w-[42px] min-h-[42px] rounded-xl bg-orange-600 hover:bg-orange-700 text-white inline-flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 shrink-0"
        >
          {isSending && !draft.trim() ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>
    </>
  );

  return (
    <>
      {/* DESKTOP: Clean Grounded Chat Pill (Bottom-Right) */}
      <AnimatePresence>
        {!open && !isMobileViewport && (
          <motion.button
            key="desktop-chat-trigger"
            type="button"
            onClick={onOpen}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
            aria-label={
              unreadCount > 0 ? `Mở chat nhóm (${unreadCount} tin chưa đọc)` : 'Mở chat nhóm'
            }
            className="inline-flex fixed bottom-6 right-6 z-40 h-12 px-4 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 shadow-lg shadow-slate-900/10 items-center gap-2 text-sm font-bold active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <MessageCircle className="w-4 h-4 text-orange-600 shrink-0" />
            <span>Chat nhóm</span>
            {unreadCount > 0 && (
              <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-orange-600 text-white text-[11px] font-mono font-bold flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* DESKTOP: Clean Floating Chat Window (mounted ONLY on desktop so refs never collide) */}
      <AnimatePresence>
        {open && !isMobileViewport && (
          <motion.section
            key="desktop-chat-popup"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            aria-label="Khung chat nhóm"
            className="flex fixed bottom-6 right-6 z-40 w-[360px] h-[490px] max-h-[78dvh] bg-white rounded-2xl border border-slate-200 shadow-2xl shadow-slate-900/12 flex-col overflow-hidden"
          >
            {renderChatBody(false)}
          </motion.section>
        )}
      </AnimatePresence>

      {/* MOBILE: Clean Native Bottom Sheet (mounted ONLY on mobile so refs never collide) */}
      <AnimatePresence>
        {open && isMobileViewport && (
          <motion.div
            key="mobile-chat-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-slate-950/45 flex items-end"
          >
            <motion.section
              key="mobile-chat-sheet"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 400, damping: 38 }}
              onClick={(e) => e.stopPropagation()}
              aria-label="Khung chat nhóm"
              className="w-full h-[82dvh] max-h-[88dvh] bg-white rounded-t-3xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="shrink-0 pt-2 pb-0.5 flex justify-center bg-white">
                <span className="w-9 h-1 rounded-full bg-slate-300" />
              </div>
              {renderChatBody(true)}
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
