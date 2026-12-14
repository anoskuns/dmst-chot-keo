import { useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import { RoomData } from '../types/room';
import { buildInviteLink, copyToClipboard, shareInviteLink } from '../utils/calculations';
import { RoomQrCode } from './RoomQrCode';

interface ShareRoomModalProps {
  room: RoomData;
  onClose: () => void;
}

export function ShareRoomModal({ room, onClose }: ShareRoomModalProps) {
  const inviteLink = buildInviteLink(room.code);
  const [feedback, setFeedback] = useState<{
    target: 'code' | 'link' | 'share';
    ok: boolean;
    message: string;
  } | null>(null);

  const handleCopy = async (target: 'code' | 'link', value: string) => {
    const res = await copyToClipboard(value);
    setFeedback({ target, ...res });
  };

  const handleShare = async () => {
    const res = await shareInviteLink({
      title: room.title,
      roomCode: room.code,
      area: room.area,
    });
    if (res.message) {
      setFeedback({ target: 'share', ok: res.ok, message: res.message });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <h2 id="share-modal-title" className="text-xl font-bold text-slate-900">
            Mời vào phòng
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ mời bạn"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-col items-center text-center sm:items-start sm:text-left gap-3 flex-1 min-w-0">
              <div>
                <p className="text-xs font-medium text-slate-500">Mã phòng</p>
                <p className="text-3xl font-mono font-bold text-slate-900 tracking-wider mt-0.5">
                  {room.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy('code', room.code)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-100 whitespace-nowrap"
              >
                {feedback?.target === 'code' && feedback.ok ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Sao chép mã</span>
              </button>
            </div>

            <RoomQrCode
              inviteLink={inviteLink}
              roomCode={room.code}
              roomTitle={room.title}
              size={148}
            />
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-2">
            <p className="text-xs font-medium text-slate-500">Đường dẫn mời</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={inviteLink}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Đường dẫn mời"
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white border border-slate-200 font-mono text-xs text-slate-700"
              />
              <button
                type="button"
                onClick={() => handleCopy('link', inviteLink)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-orange-700 whitespace-nowrap shrink-0"
              >
                {feedback?.target === 'link' && feedback.ok ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Sao chép link</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-4 h-4" />
                <span>Chia sẻ</span>
              </button>
            </div>
          </div>

          {feedback && (
            <p
              role="status"
              className={`text-xs font-medium ${feedback.ok ? 'text-emerald-700' : 'text-rose-700'}`}
            >
              {feedback.message}
            </p>
          )}
        </div>

        <p className="text-xs text-slate-500">
          {room.isDemo
            ? 'Phòng mẫu để trải nghiệm nhanh luồng chọn giờ, ngân sách và quẹt địa điểm.'
            : 'Link mời hỗ trợ mở trực tiếp và đồng bộ lượt quẹt realtime cùng cả nhóm.'}
        </p>
      </div>
    </div>
  );
}
