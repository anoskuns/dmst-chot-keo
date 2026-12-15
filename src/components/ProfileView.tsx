import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  Heart,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatAuthError, useAuth } from '../contexts/AuthContext';
import { PlannerTabId, ProfileTabId, TripStatus, UserTrip } from '../types/room';

interface ProfileViewProps {
  initialTab?: ProfileTabId;
  onOpenAuthModal: (reason?: string) => void;
  onOpenTripRoom: (roomCode: string) => Promise<void>;
  onOpenTripPlanner?: (roomCode: string, tab: PlannerTabId) => Promise<void>;
  onCreateRoom: () => void;
  onSignedOut: () => void;
}

const STATUS_LABELS: Record<TripStatus, string> = {
  upcoming: 'Sắp diễn ra',
  completed: 'Đã hoàn thành',
  cancelled: 'Đã hủy',
};

const STATUS_STYLES: Record<TripStatus, string> = {
  upcoming: 'text-orange-700',
  completed: 'text-emerald-700',
  cancelled: 'text-slate-500',
};

function formatShortDateTime(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function ProfileView({
  initialTab = 'trips',
  onOpenAuthModal,
  onOpenTripRoom,
  onOpenTripPlanner,
  onCreateRoom,
  onSignedOut,
}: ProfileViewProps) {
  const {
    user,
    profile,
    trips,
    roomHistory,
    favorites,
    authReady,
    isPasswordAccount,
    saveProfile,
    changePassword,
    signOutUser,
    changeTripStatus,
    removeTrip,
    isFavorited,
    toggleFavorite,
    enableProfileCollections,
  } = useAuth();

  useEffect(() => {
    enableProfileCollections();
  }, [enableProfileCollections]);

  const [activeTab, setActiveTab] = useState<ProfileTabId>(initialTab);

  // Filters for My Trips
  const [statusFilter, setStatusFilter] = useState<'all' | TripStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  // Detail modal
  const [selectedTrip, setSelectedTrip] = useState<UserTrip | null>(null);
  const [openingRoomCode, setOpeningRoomCode] = useState<string | null>(null);

  // Profile editor state
  const [isEditingInline, setIsEditingInline] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhoto, setEditPhoto] = useState('');
  const [editBio, setEditBio] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Password change state
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const openEditor = () => {
    setEditName(profile?.displayName || user?.displayName || '');
    setEditPhoto(profile?.photoURL || user?.photoURL || '');
    setEditBio(profile?.bio || '');
    setProfileMsg(null);
    setIsEditingInline(true);
    setActiveTab('settings');
  };

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = trips.filter((trip) => {
      if (statusFilter !== 'all' && trip.status !== statusFilter) return false;
      if (q) {
        const hay = `${trip.title} ${trip.area} ${trip.roomCode} ${trip.confirmedPlaceName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) =>
      sortOrder === 'newest' ? b.createdAtMs - a.createdAtMs : a.createdAtMs - b.createdAtMs
    );
  }, [trips, statusFilter, searchQuery, sortOrder]);

  // Real data statistics ONLY
  const stats = useMemo(() => {
    const createdCount = trips.filter((t) => t.role === 'creator').length;
    const joinedCount = trips.length;
    const completedCount = trips.filter((t) => t.status === 'completed').length;

    const myNameNorm = (profile?.displayName || user?.displayName || '').trim().toLowerCase();
    const companions = new Set<string>();
    for (const trip of trips) {
      for (const name of trip.memberNames) {
        const norm = name.trim().toLowerCase();
        if (norm && norm !== myNameNorm) {
          companions.add(norm);
        }
      }
    }

    return {
      createdCount,
      joinedCount,
      completedCount,
      companionCount: companions.size,
    };
  }, [trips, profile?.displayName, user?.displayName]);

  if (!authReady) {
    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-20 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
      </main>
    );
  }

  // Protected route guard
  if (!user) {
    return (
      <main className="max-w-lg mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="bg-white rounded-3xl border border-slate-200 p-7 sm:p-9 text-center space-y-5 shadow-xs">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <Compass className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-slate-900 font-display">
              Đăng nhập để xem Hồ sơ của tôi
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Khu vực hồ sơ lưu trữ toàn bộ kèo bạn đã tạo, đã tham gia và danh sách địa điểm yêu
              thích theo tài khoản riêng của bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenAuthModal('Vui lòng đăng nhập để truy cập Hồ sơ cá nhân.')}
            className="min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
          >
            <span>Đăng nhập / Đăng ký</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    );
  }

  const displayName = profile?.displayName || user.displayName || 'Thành viên Chốt Kèo';
  const email = profile?.email || user.email || '';
  const photoURL = profile?.photoURL || user.photoURL || '';
  const bio = profile?.bio || '';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      setProfileMsg({ ok: false, text: 'Tên hiển thị không được để trống.' });
      return;
    }
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      await saveProfile({
        displayName: editName.trim(),
        photoURL: editPhoto.trim(),
        bio: editBio.trim(),
      });
      setProfileMsg({ ok: true, text: 'Đã cập nhật thông tin cá nhân.' });
      setIsEditingInline(false);
    } catch (err) {
      setProfileMsg({ ok: false, text: formatAuthError(err) });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (!currentPw) {
      setPwMsg({ ok: false, text: 'Vui lòng nhập mật khẩu hiện tại.' });
      return;
    }
    if (newPw.length < 6) {
      setPwMsg({ ok: false, text: 'Mật khẩu mới cần tối thiểu 6 ký tự.' });
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwMsg({ ok: false, text: 'Xác nhận mật khẩu mới không khớp.' });
      return;
    }

    setPwSaving(true);
    try {
      await changePassword(currentPw, newPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
      setPwMsg({ ok: true, text: 'Đổi mật khẩu thành công.' });
    } catch (err) {
      setPwMsg({ ok: false, text: formatAuthError(err) });
    } finally {
      setPwSaving(false);
    }
  };

  const handleOpenRoom = async (roomCode: string) => {
    setOpeningRoomCode(roomCode);
    try {
      await onOpenTripRoom(roomCode);
    } finally {
      setOpeningRoomCode(null);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    onSignedOut();
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* 2.1 Profile Identity Card */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {photoURL ? (
              <img
                src={photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-slate-200 shrink-0 bg-slate-100"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-orange-600 text-white font-display font-extrabold text-2xl flex items-center justify-center shrink-0">
                {initials || 'CK'}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display truncate">
                {displayName}
              </h1>
              <p className="text-sm text-slate-500 truncate">{email}</p>
              {bio && <p className="text-sm text-slate-700 leading-relaxed max-w-xl">{bio}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openEditor}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Pencil className="w-4 h-4" />
              <span>Chỉnh sửa</span>
            </button>
            <button
              type="button"
              onClick={onCreateRoom}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo kèo mới</span>
            </button>
          </div>
        </div>

        {/* Real Activity Stats Bar (Only real data) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
          <div>
            <p className="text-xs font-medium text-slate-500">Kèo đã tạo</p>
            <p className="text-2xl font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
              {stats.createdCount}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Kèo đã tham gia</p>
            <p className="text-2xl font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
              {stats.joinedCount}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Đã hoàn thành</p>
            <p className="text-2xl font-mono font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {stats.completedCount}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Bạn bè đi cùng</p>
            <p className="text-2xl font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
              {stats.companionCount}
            </p>
          </div>
        </div>
      </section>

      {/* Profile Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Mục hồ sơ cá nhân"
        className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-2xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trips'}
          onClick={() => setActiveTab('trips')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'trips'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>Lịch sử Chốt Kèo</span>
          <span className="font-mono text-xs opacity-75 tabular-nums">
            ({Math.max(trips.length, roomHistory.length)})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'favorites'}
          onClick={() => setActiveTab('favorites')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'favorites'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Heart className="w-4 h-4" />
          <span>Yêu thích</span>
          <span className="font-mono text-xs opacity-75 tabular-nums">({favorites.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'settings'}
          onClick={() => {
            setEditName(displayName);
            setEditPhoto(photoURL);
            setEditBio(bio);
            setActiveTab('settings');
          }}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
            activeTab === 'settings'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Cài đặt</span>
        </button>
      </div>

      {/* TAB 1: LỊCH SỬ CHỐT KÈO (Realtime Room History + Saved Trips) */}
      {activeTab === 'trips' && (
        <section className="space-y-6">
          {roomHistory.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                    Phòng nhóm Realtime gần đây
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tự động đồng bộ từ tài khoản Google của bạn — bấm vào để quay lại phòng bất cứ lúc nào.
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg tabular-nums shrink-0">
                  {roomHistory.length} phòng
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {roomHistory.slice(0, 9).map((entry) => {
                  const phaseLabel =
                    entry.roomPhase === 'completed'
                      ? 'Đã chốt kèo'
                      : entry.roomPhase === 'waiting'
                        ? 'Phòng chờ'
                        : 'Đang quẹt';
                  const phaseClass =
                    entry.roomPhase === 'completed'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : entry.roomPhase === 'waiting'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-orange-50 text-orange-700 border-orange-200';

                  return (
                    <div
                      key={entry.roomCode}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-600">
                            #{entry.roomCode} · {entry.role === 'host' ? 'Chủ phòng' : 'Thành viên'}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap ${phaseClass}`}
                          >
                            {phaseLabel}
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-slate-900 truncate">{entry.title}</h3>
                        <p className="text-xs text-slate-500 truncate">
                          {entry.area} · {entry.memberCount} thành viên ·{' '}
                          {formatShortDateTime(entry.updatedAtMs)}
                        </p>

                        {entry.matchedPlaceName && (
                          <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1 truncate pt-0.5">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Chốt: {entry.matchedPlaceName}</span>
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={openingRoomCode === entry.roomCode}
                          onClick={() => void handleOpenRoom(entry.roomCode)}
                          className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
                        >
                          {openingRoomCode === entry.roomCode ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <span>Vào lại phòng</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                        {entry.matchedPlaceMapsUrl && (
                          <a
                            href={entry.matchedPlaceMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <MapPin className="w-3.5 h-3.5 text-orange-600" />
                            <span>Maps</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search, Filter & Sort Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên kèo, địa điểm, mã phòng..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'Tất cả' },
                    { id: 'upcoming', label: 'Sắp diễn ra' },
                    { id: 'completed', label: 'Hoàn thành' },
                    { id: 'cancelled', label: 'Đã hủy' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStatusFilter(item.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      statusFilter === item.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Sắp xếp theo thời gian"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="newest">Mới nhất trước</option>
                <option value="oldest">Cũ nhất trước</option>
              </select>
            </div>
          </div>

          {filteredTrips.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-4">
              <p className="text-base font-bold text-slate-900">
                {trips.length === 0
                  ? 'Bạn chưa có chuyến đi nào được lưu'
                  : 'Không tìm thấy kèo phù hợp với bộ lọc'}
              </p>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                {trips.length === 0
                  ? 'Khi bạn tạo phòng mới hoặc tham gia một kèo bất kỳ, chuyến đi sẽ tự động xuất hiện tại đây.'
                  : 'Thử xóa từ khóa tìm kiếm hoặc chuyển bộ lọc trạng thái về Tất cả.'}
              </p>
              {trips.length === 0 && (
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tạo kèo đầu tiên</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredTrips.map((trip) => {
                const fav = isFavorited('room', trip.roomCode);
                return (
                  <article
                    key={trip.id}
                    className="bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md"
                  >
                    <div>
                      {/* Cover */}
                      <div className="relative aspect-[16/10] bg-slate-900 overflow-hidden">
                        {trip.coverImage ? (
                          <img
                            src={trip.coverImage}
                            alt={trip.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center text-white/90 font-display font-bold text-lg px-4 text-center">
                            {trip.area || trip.title}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />

                        <button
                          type="button"
                          onClick={() =>
                            toggleFavorite({
                              itemType: 'room',
                              itemId: trip.roomCode,
                              title: trip.title,
                              subtitle: trip.eventDate || trip.activities.join(' · '),
                              area: trip.area,
                              imageUrl: trip.coverImage,
                              googleMapsUrl: '',
                              roomCode: trip.roomCode,
                            })
                          }
                          aria-label={fav ? 'Bỏ yêu thích kèo' : 'Yêu thích kèo'}
                          className="absolute top-3 right-3 min-w-[40px] min-h-[40px] rounded-full bg-black/50 backdrop-blur-xs text-white inline-flex items-center justify-center hover:bg-black/70 transition-colors"
                        >
                          <Heart
                            className={`w-4 h-4 ${fav ? 'fill-orange-500 text-orange-500' : ''}`}
                          />
                        </button>

                        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                          <p className="text-[11px] font-mono text-white/85">
                            {trip.roomCode} ·{' '}
                            {trip.role === 'creator' ? 'Người tạo kèo' : 'Người tham gia'}
                          </p>
                          <h3 className="text-lg font-extrabold leading-snug line-clamp-1 mt-0.5">
                            {trip.title}
                          </h3>
                        </div>
                      </div>

                      {/* Card Metadata */}
                      <div className="p-4 space-y-2.5 text-xs text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-bold ${STATUS_STYLES[trip.status]}`}>
                            {STATUS_LABELS[trip.status]}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            Tạo {formatShortDateTime(trip.createdAtMs)}
                          </span>
                        </div>

                        <p className="flex items-center gap-1.5 text-slate-700 font-medium truncate">
                          <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                          <span className="truncate">
                            {trip.confirmedPlaceName || trip.area}
                          </span>
                        </p>

                        <p className="flex items-center gap-1.5 text-slate-600 truncate">
                          <CalendarDays className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{trip.eventDate || 'Chưa chốt ngày'}</span>
                        </p>

                        <p className="flex items-center gap-1.5 text-slate-600 truncate">
                          <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {trip.memberNames.length} thành viên
                            {trip.memberNames.length > 0
                              ? `: ${trip.memberNames.slice(0, 3).join(', ')}${
                                  trip.memberNames.length > 3
                                    ? ` +${trip.memberNames.length - 3}`
                                    : ''
                                }`
                              : ''}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2">
                      {trip.hasTripPlanner && trip.status !== 'cancelled' && onOpenTripPlanner && (
                        <div className="grid grid-cols-4 gap-1">
                          {(
                            [
                              { id: 'itinerary', label: 'Lịch trình' },
                              { id: 'packing', label: 'Hành trang' },
                              { id: 'expenses', label: 'Chi phí' },
                              { id: 'tasks', label: 'Phân công' },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => onOpenTripPlanner(trip.roomCode, tab.id)}
                              className="min-h-[32px] px-1.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-800 text-[11px] font-semibold transition-colors whitespace-nowrap truncate"
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        {trip.status === 'upcoming' && (
                          <button
                            type="button"
                            disabled={openingRoomCode === trip.roomCode}
                            onClick={() => handleOpenRoom(trip.roomCode)}
                            className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            {openingRoomCode === trip.roomCode ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>
                                <span>Vào kèo</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedTrip(trip)}
                          className={`${
                            trip.status === 'upcoming' ? '' : 'flex-1'
                          } min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap`}
                        >
                          Chi tiết
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: FAVORITES */}
      {activeTab === 'favorites' && (
        <section className="space-y-4">
          {favorites.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
              <p className="text-base font-bold text-slate-900">Chưa có mục yêu thích nào</p>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Nhấn biểu tượng trái tim trên các chuyến đi hoặc khi quẹt địa điểm để lưu lại quán
                tủ của bạn.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {favorites.map((fav) => (
                <div
                  key={fav.id}
                  className="bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col justify-between"
                >
                  <div className="flex items-start gap-3.5 p-4">
                    <div className="w-20 h-20 rounded-2xl overflow-hidden bg-slate-100 shrink-0">
                      {fav.imageUrl ? (
                        <img
                          src={fav.imageUrl}
                          alt={fav.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-orange-50 text-orange-600 flex items-center justify-center">
                          <Heart className="w-5 h-5" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11px] font-semibold text-orange-600">
                        {fav.itemType === 'room' ? 'Kèo đã lưu' : 'Địa điểm yêu thích'}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{fav.title}</h3>
                      {fav.area && <p className="text-xs text-slate-500 truncate">{fav.area}</p>}
                      {fav.subtitle && (
                        <p className="text-xs text-slate-600 truncate">{fav.subtitle}</p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    {fav.itemType === 'room' && fav.roomCode ? (
                      <button
                        type="button"
                        onClick={() => handleOpenRoom(fav.roomCode)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <span>Mở kèo</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : fav.googleMapsUrl ? (
                      <a
                        href={fav.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-orange-50 text-slate-800 hover:text-orange-700 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MapPin className="w-3.5 h-3.5 text-orange-600" />
                        <span>Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <div />
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        toggleFavorite({
                          itemType: fav.itemType,
                          itemId: fav.itemId,
                          title: fav.title,
                          subtitle: fav.subtitle,
                          area: fav.area,
                          imageUrl: fav.imageUrl,
                          googleMapsUrl: fav.googleMapsUrl,
                          roomCode: fav.roomCode,
                        })
                      }
                      className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      Bỏ yêu thích
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: ACCOUNT SETTINGS */}
      {activeTab === 'settings' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Edit Personal Info */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">Thông tin cá nhân</h2>

            <div className="space-y-1.5">
              <label htmlFor="profile-name" className="block text-xs font-semibold text-slate-700">
                Tên hiển thị
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={80}
                value={isEditingInline ? editName : editName || displayName}
                onChange={(e) => {
                  setIsEditingInline(true);
                  setEditName(e.target.value);
                }}
                className="w-full min-h-[46px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-photo" className="block text-xs font-semibold text-slate-700">
                Đường dẫn ảnh đại diện (URL)
              </label>
              <input
                id="profile-photo"
                type="url"
                maxLength={600}
                value={isEditingInline ? editPhoto : editPhoto || photoURL}
                onChange={(e) => {
                  setIsEditingInline(true);
                  setEditPhoto(e.target.value);
                }}
                placeholder="https://..."
                className="w-full min-h-[46px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-bio" className="block text-xs font-semibold text-slate-700">
                Giới thiệu ngắn
              </label>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={300}
                value={isEditingInline ? editBio : editBio || bio}
                onChange={(e) => {
                  setIsEditingInline(true);
                  setEditBio(e.target.value);
                }}
                placeholder="Thích cà phê sân vườn, săn quán ốc đêm và boardgame cuối tuần..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            {profileMsg && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  profileMsg.ok ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {profileMsg.text}
              </p>
            )}

            <button
              type="submit"
              disabled={profileSaving}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              {profileSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>Lưu thay đổi</span>
            </button>
          </form>

          {/* Security & Sign Out */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-500" />
                <span>Bảo mật mật khẩu</span>
              </h2>

              {isPasswordAccount ? (
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="Mật khẩu hiện tại"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmNewPw}
                    onChange={(e) => setConfirmNewPw(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />

                  {pwMsg && (
                    <p
                      role="status"
                      className={`text-xs font-medium ${
                        pwMsg.ok ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {pwMsg.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {pwSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Đổi mật khẩu</span>
                  </button>
                </form>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tài khoản này đăng nhập bằng <strong>Google</strong>. Mật khẩu và bảo mật được
                  quản lý trực tiếp bởi tài khoản Google của bạn.
                </p>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-6 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Phiên đăng nhập</h3>
                <p className="text-xs text-slate-500">{email}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Trip Detail Modal */}
      {selectedTrip && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="trip-detail-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setSelectedTrip(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 p-6 space-y-5 shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden -mt-2" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-500">
                  {selectedTrip.roomCode} ·{' '}
                  {selectedTrip.role === 'creator' ? 'Người tạo kèo' : 'Người tham gia'} ·{' '}
                  <span className={`font-sans font-bold ${STATUS_STYLES[selectedTrip.status]}`}>
                    {STATUS_LABELS[selectedTrip.status]}
                  </span>
                </p>
                <h2
                  id="trip-detail-title"
                  className="text-xl font-extrabold text-slate-900 font-display mt-1"
                >
                  {selectedTrip.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTrip(null)}
                aria-label="Đóng chi tiết"
                className="min-w-[40px] min-h-[40px] -mr-2 -mt-1 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Khu vực</span>
                <span className="font-semibold text-slate-900 text-right">{selectedTrip.area}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Thời gian</span>
                <span className="font-semibold text-slate-900 text-right">
                  {selectedTrip.confirmedSlotLabel || selectedTrip.eventDate || 'Chưa chốt'}
                </span>
              </div>
              {selectedTrip.confirmedPlaceName && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Địa điểm chốt</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {selectedTrip.confirmedPlaceName}
                  </span>
                </div>
              )}
              {selectedTrip.confirmedBudgetSummary && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Ngân sách chung</span>
                  <span className="font-mono font-semibold text-slate-900 text-right tabular-nums">
                    {selectedTrip.confirmedBudgetSummary}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Thành viên</span>
                <span className="font-medium text-slate-900 text-right">
                  {selectedTrip.memberNames.join(', ') || 'Chưa có'}
                </span>
              </div>
            </div>

            {selectedTrip.hasTripPlanner &&
              selectedTrip.status !== 'cancelled' &&
              onOpenTripPlanner && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">Mở nhanh Trip Planner</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'itinerary', label: 'Lịch trình' },
                        { id: 'packing', label: 'Hành trang' },
                        { id: 'expenses', label: 'Chi phí' },
                        { id: 'tasks', label: 'Phân công' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          const code = selectedTrip.roomCode;
                          setSelectedTrip(null);
                          void onOpenTripPlanner(code, tab.id);
                        }}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-800 text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Status Updates */}
            {selectedTrip.status !== 'cancelled' && (
              <div className="flex flex-wrap gap-2">
                {selectedTrip.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await changeTripStatus(selectedTrip.id, 'completed');
                      setSelectedTrip({ ...selectedTrip, status: 'completed' });
                    }}
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Đánh dấu đã hoàn thành</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await changeTripStatus(selectedTrip.id, 'cancelled');
                    setSelectedTrip({ ...selectedTrip, status: 'cancelled' });
                  }}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs font-semibold transition-colors"
                >
                  Đánh dấu đã hủy
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={async () => {
                  const id = selectedTrip.id;
                  setSelectedTrip(null);
                  await removeTrip(id);
                }}
                className="min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xóa khỏi lịch sử</span>
              </button>

              {selectedTrip.status !== 'cancelled' && (
                <button
                  type="button"
                  onClick={() => {
                    const code = selectedTrip.roomCode;
                    setSelectedTrip(null);
                    handleOpenRoom(code);
                  }}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <span>Truy cập phòng</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
