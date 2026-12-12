import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, Search, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_ROOM_CODE, EXPIRED_ROOM_CODE } from '../data/demoData';
import { RoomData } from '../types/room';
import { extractRoomCode, formatRoomActivities, getMemberCompletionCount } from '../utils/calculations';

interface JoinRoomViewProps {
  rooms: Record<string, RoomData>;
  prefillCode?: string;
  initialError?: string;
  onLookupRemoteRoom?: (roomCode: string) => Promise<RoomData | null>;
  onRequireAuthForRoom?: (roomCode: string) => void;
  onJoinAsNewMember: (roomCode: string, nickname: string) => { ok: boolean; error?: string };
  onJoinAsExistingMember: (roomCode: string, memberId: string) => void;
  onBackHome: () => void;
}

export function JoinRoomView({
  rooms,
  prefillCode = '',
  initialError = '',
  onLookupRemoteRoom,
  onRequireAuthForRoom,
  onJoinAsNewMember,
  onJoinAsExistingMember,
  onBackHome,
}: JoinRoomViewProps) {
  const { user, profile } = useAuth();
  const [codeInput, setCodeInput] = useState(prefillCode);
  const [lookupError, setLookupError] = useState(initialError);
  const [selectedRoomCode, setSelectedRoomCode] = useState<string | null>(() => {
    const normalized = extractRoomCode(prefillCode);
    const match = rooms[normalized];
    return match && match.status === 'active' ? match.code : null;
  });

  const [nickname, setNickname] = useState('');
  const [nicknameError, setNicknameError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const nicknameInputRef = useRef<HTMLInputElement | null>(null);
  const roomFoundSectionRef = useRef<HTMLElement | null>(null);

  // Prefill nickname from signed-in account if user hasn't typed one yet
  useEffect(() => {
    const defaultName = profile?.displayName || user?.displayName || '';
    if (defaultName && !nickname) {
      setNickname(defaultName.slice(0, 24));
    }
  }, [profile?.displayName, user?.displayName, nickname]);

  useEffect(() => {
    let cancelled = false;

    const resolvePrefill = async () => {
      if (!prefillCode) return;
      const normalized = extractRoomCode(prefillCode);
      setCodeInput(normalized);
      const localRoom = rooms[normalized];

      if (localRoom) {
        if (localRoom.status === 'expired') {
          setSelectedRoomCode(null);
          setLookupError(`Phòng “${localRoom.title}” (${localRoom.code}) đã hết hạn.`);
        } else {
          setSelectedRoomCode(localRoom.code);
          setLookupError('');
        }
        return;
      }

      if (onLookupRemoteRoom) {
        setIsChecking(true);
        const remote = await onLookupRemoteRoom(normalized);
        if (cancelled) return;
        setIsChecking(false);

        if (remote) {
          if (remote.status === 'expired') {
            setSelectedRoomCode(null);
            setLookupError(`Phòng “${remote.title}” (${remote.code}) đã hết hạn.`);
          } else {
            setSelectedRoomCode(remote.code);
            setLookupError('');
          }
          return;
        }
      }

      if (!cancelled) {
        setSelectedRoomCode(null);
        setLookupError(initialError || `Không tìm thấy phòng “${normalized}”.`);
      }
    };

    void resolvePrefill();
    return () => {
      cancelled = true;
    };
  }, [prefillCode, rooms, onLookupRemoteRoom, initialError]);

  const activeRoom = selectedRoomCode ? rooms[selectedRoomCode] : null;

  const handleFindRoom = async (e: FormEvent) => {
    e.preventDefault();
    const extracted = extractRoomCode(codeInput);
    if (!extracted) {
      setLookupError('Nhập mã phòng hoặc dán link mời.');
      setSelectedRoomCode(null);
      return;
    }

    const isSample = extracted === DEMO_ROOM_CODE || extracted === EXPIRED_ROOM_CODE;
    if (!user && !isSample && onRequireAuthForRoom) {
      onRequireAuthForRoom(extracted);
      return;
    }

    setIsChecking(true);
    setLookupError('');

    let found: RoomData | null = rooms[extracted] || null;
    if (!found && onLookupRemoteRoom) {
      found = await onLookupRemoteRoom(extracted);
    }

    if (!found) {
      setSelectedRoomCode(null);
      setLookupError(`Không tìm thấy phòng “${extracted}”.`);
    } else if (found.status === 'expired') {
      setSelectedRoomCode(null);
      setLookupError(`Phòng “${found.title}” (${found.code}) đã hết hạn.`);
    } else {
      setSelectedRoomCode(found.code);
      setLookupError('');
      setNicknameError('');
    }
    setIsChecking(false);
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;

    const cleanName = nickname.trim();
    if (!cleanName) {
      setNicknameError('Nhập biệt danh của bạn.');
      nicknameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nicknameInputRef.current?.focus({ preventScroll: true });
      return;
    }
    if (cleanName.length > 24) {
      setNicknameError('Tối đa 24 ký tự.');
      nicknameInputRef.current?.focus({ preventScroll: true });
      return;
    }

    const res = onJoinAsNewMember(activeRoom.code, cleanName);
    if (!res.ok && res.error) setNicknameError(res.error);
  };

  const quickLookup = (code: string) => {
    setCodeInput(code);
    setLookupError('');
    const found = rooms[code];
    if (!found) {
      setSelectedRoomCode(null);
      setLookupError(`Không tìm thấy phòng “${code}”.`);
    } else if (found.status === 'expired') {
      setSelectedRoomCode(null);
      setLookupError(`Phòng “${found.title}” (${found.code}) đã hết hạn.`);
    } else {
      setSelectedRoomCode(found.code);
      setNicknameError('');
    }
  };

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Tham gia phòng</h1>

      <form
        onSubmit={handleFindRoom}
        className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3.5"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="room-code-input"
            type="text"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              if (lookupError) setLookupError('');
            }}
            placeholder="Mã phòng hoặc link mời (VD: DEMO-Q3)"
            aria-label="Mã phòng hoặc đường dẫn mời"
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 placeholder:text-slate-400 font-mono focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <button
            type="submit"
            disabled={isChecking}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Tìm phòng</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => quickLookup(DEMO_ROOM_CODE)}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 text-slate-800 hover:text-orange-700 font-mono font-semibold"
          >
            {DEMO_ROOM_CODE}
          </button>
          <button
            type="button"
            onClick={() => quickLookup(EXPIRED_ROOM_CODE)}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 font-mono"
          >
            {EXPIRED_ROOM_CODE}
          </button>
        </div>

        {lookupError && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-sm text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{lookupError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => quickLookup(DEMO_ROOM_CODE)}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-800 text-xs font-semibold"
              >
                Phòng demo
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Quay lại
              </button>
            </div>
          </div>
        )}
      </form>

      {activeRoom && (
        <section
          ref={roomFoundSectionRef}
          className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5 scroll-mt-24"
        >
          {(() => {
            const { completedMembers, totalMembers } = getMemberCompletionCount(activeRoom);
            return (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {activeRoom.code}
                    {activeRoom.isDemo ? ' · Dữ liệu minh họa' : ''}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900">{activeRoom.title}</h2>
                  <p className="text-sm text-slate-600">
                    {activeRoom.area} · {formatRoomActivities(activeRoom)}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                  {completedMembers}/{totalMembers} xong
                </span>
              </div>
            );
          })()}

          <form onSubmit={handleJoinSubmit} noValidate className="space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="nickname-input" className="block text-sm font-semibold text-slate-900">
                Biệt danh <span className="text-rose-600">*</span>
              </label>
              <input
                ref={nicknameInputRef}
                id="nickname-input"
                type="text"
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (nicknameError) setNicknameError('');
                }}
                placeholder="An, Khoa, Nhi..."
                autoComplete="off"
                className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                  nicknameError ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300 bg-white'
                }`}
              />
              {nicknameError && (
                <p className="text-xs font-medium text-rose-600" role="alert">
                  {nicknameError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all"
            >
              <UserPlus className="w-5 h-5" />
              <span>Vào phòng</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>

          {activeRoom.isDemo && activeRoom.members.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <p className="text-xs font-semibold text-slate-500">
                Hoặc chọn thành viên mẫu (chỉ trong phòng Demo):
              </p>
              <div className="flex flex-wrap gap-2">
                {activeRoom.members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onJoinAsExistingMember(activeRoom.code, member.id)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    {member.nickname}
                    {member.isHost ? ' · Tạo phòng' : ''}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!activeRoom.isDemo &&
            user &&
            (() => {
              const ownMember = activeRoom.members.find((m) => m.userId === user.uid);
              if (!ownMember) return null;
              return (
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-500">
                    Tài khoản của bạn đã có trong phòng này:
                  </p>
                  <button
                    type="button"
                    onClick={() => onJoinAsExistingMember(activeRoom.code, ownMember.id)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-semibold transition-colors inline-flex items-center gap-2"
                  >
                    <span>
                      Tiếp tục với tên {ownMember.nickname}
                      {ownMember.isHost ? ' · Chủ phòng' : ''}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })()}
        </section>
      )}
    </main>
  );
}
