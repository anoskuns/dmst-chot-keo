import { FormEvent, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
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
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [localError, setLocalError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const myKey = currentMember.userId || currentMember.id;
  const hostUid = room.hostId || room.ownerId || '';
  const isExpired = room.status === 'expired';
  const onlineCount = Math.max(1, room.members.filter((m) => m.isOnline).length);
  const headerAvatars = room.members.slice(0, 3);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const sendText = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || sending || isExpired) return;
    setLocalError('');
    setSending(true);
    try {
      await onSendMessage(clean);
      setDraft('');
    } catch (err) {
      setLocalError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể gửi tin nhắn lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendText(draft);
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
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-2.5 bg-slate-50">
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
        <div ref={listEndRef} />
      </div>

      {/* Simple Neutral Quick Replies */}
      {!isExpired && (
        <div className="shrink-0 px-3 pt-2 pb-1.5 bg-white border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {QUICK_REPLIES.map((reply) => (
            <button
              key={reply}
              type="button"
              disabled={sending}
              onClick={() => void sendText(reply)}
              className="min-h-[30px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-medium whitespace-nowrap shrink-0 active:scale-[0.97] transition-all disabled:opacity-50"
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {/* Clean Input Composer */}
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
          disabled={sending || isExpired}
          maxLength={MAX_MESSAGE_CHARS}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={isExpired ? 'Phòng đã hết hạn' : 'Nhập tin nhắn...'}
          className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-orange-500 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/15 disabled:opacity-60 transition-colors"
        />
        <button
          type="submit"
          disabled={sending || isExpired || !draft.trim()}
          aria-label="Gửi tin nhắn"
          className="min-w-[42px] min-h-[42px] rounded-xl bg-orange-600 hover:bg-orange-700 text-white inline-flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 shrink-0"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </>
  );

  return (
    <>
      {/* DESKTOP: Clean Grounded Chat Pill (Bottom-Right) */}
      <AnimatePresence>
        {!open && (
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
            className="hidden sm:inline-flex fixed bottom-6 right-6 z-40 h-12 px-4 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 shadow-lg shadow-slate-900/10 items-center gap-2 text-sm font-bold active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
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

      {/* DESKTOP: Clean Floating Chat Window */}
      <AnimatePresence>
        {open && (
          <motion.section
            key="desktop-chat-popup"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            aria-label="Khung chat nhóm"
            className="hidden sm:flex fixed bottom-6 right-6 z-40 w-[360px] h-[490px] max-h-[78dvh] bg-white rounded-2xl border border-slate-200 shadow-2xl shadow-slate-900/12 flex-col overflow-hidden"
          >
            {renderChatBody(false)}
          </motion.section>
        )}
      </AnimatePresence>

      {/* MOBILE: Clean Native Bottom Sheet */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="mobile-chat-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="sm:hidden fixed inset-0 z-50 bg-slate-950/45 flex items-end"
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
