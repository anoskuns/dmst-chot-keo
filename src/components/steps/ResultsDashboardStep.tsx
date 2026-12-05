import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Heart,
  Lock,
  MapPin,
  ShieldCheck,
  Unlock,
  Users,
} from 'lucide-react';
import { ConfirmedPlan, MemberRecord, RoomData, RoomStepId } from '../../types/room';
import {
  buildInviteLink,
  buildShareSummaryText,
  calculateBudgetSummary,
  calculatePlaceSummary,
  calculateTimeSummary,
  copyToClipboard,
  formatPriceRange,
  formatRoomActivities,
  getMemberCompletionCount,
} from '../../utils/calculations';
import { PlaceImage } from '../PlaceImage';

interface ResultsDashboardStepProps {
  room: RoomData;
  currentMember: MemberRecord;
  stepNumber: number;
  onJumpToStep: (step: RoomStepId) => void;
  onToggleLock: () => void;
  onConfirmPlan: (plan: ConfirmedPlan) => void;
  onClearConfirmedPlan: () => void;
  onSwitchToHost?: () => void;
}

export function ResultsDashboardStep({
  room,
  currentMember,
  stepNumber,
  onJumpToStep,
  onToggleLock,
  onConfirmPlan,
  onClearConfirmedPlan,
  onSwitchToHost,
}: ResultsDashboardStepProps) {
  const { time: showTime, budget: showBudget, places: showPlaces } = room.features;
  const activeFeatureCount = Number(showTime) + Number(showBudget) + Number(showPlaces);

  const timeSummary = useMemo(() => calculateTimeSummary(room), [room]);
  const budgetSummary = useMemo(() => calculateBudgetSummary(room), [room]);
  const placeSummary = useMemo(
    () => calculatePlaceSummary(room, budgetSummary),
    [room, budgetSummary]
  );
  const { completedMembers, totalMembers } = useMemo(
    () => getMemberCompletionCount(room),
    [room]
  );

  const shareText = useMemo(
    () => buildShareSummaryText(room, timeSummary, budgetSummary, placeSummary),
    [room, timeSummary, budgetSummary, placeSummary]
  );

  const defaultSlotKey = showTime ? timeSummary.topSlots[0]?.slotKey || null : null;
  const defaultPlaceId = showPlaces
    ? placeSummary.leaders[0]?.place.id || room.places[0]?.id || null
    : null;

  const [selectedConfirmSlot, setSelectedConfirmSlot] = useState<string | null>(defaultSlotKey);
  const [selectedConfirmPlace, setSelectedConfirmPlace] = useState<string | null>(defaultPlaceId);
  const [copyFeedback, setCopyFeedback] = useState<{
    target: 'summary' | 'link';
    ok: boolean;
    message: string;
  } | null>(null);

  const effectiveSlotKey =
    showTime && selectedConfirmSlot && timeSummary.slotStats[selectedConfirmSlot]
      ? selectedConfirmSlot
      : defaultSlotKey;
  const effectivePlaceId =
    showPlaces && selectedConfirmPlace && room.places.some((p) => p.id === selectedConfirmPlace)
      ? selectedConfirmPlace
      : defaultPlaceId;

  const hostMember = room.members.find((m) => m.isHost);

  // Build pending checklist strictly for enabled features
  const pendingActions: Array<{ label: string; step: RoomStepId }> = [];
  if (showTime) {
    if (currentMember.availableSlots.length === 0) {
      pendingActions.push({
        label: 'Bạn chưa chọn khung giờ rảnh ở bước Thời gian.',
        step: 'time',
      });
    } else if (timeSummary.status === 'waiting') {
      pendingActions.push({
        label: timeSummary.waitingReason || 'Cần thêm phản hồi ở bước Chọn thời gian.',
        step: 'time',
      });
    }
  }

  if (showBudget) {
    if (currentMember.privateBudgetVnd === null) {
      pendingActions.push({
        label: 'Bạn chưa nhập ngân sách tối đa riêng tư.',
        step: 'budget',
      });
    } else if (budgetSummary.submittedCount < budgetSummary.totalMembers) {
      pendingActions.push({
        label: `Còn ${budgetSummary.totalMembers - budgetSummary.submittedCount} thành viên chưa gửi ngân sách.`,
        step: 'budget',
      });
    }
  }

  if (showPlaces) {
    const myVotedPlacesCount = Object.keys(currentMember.placeVotes).length;
    if (myVotedPlacesCount < room.places.length) {
      pendingActions.push({
        label: `Bạn mới bình chọn ${myVotedPlacesCount}/${room.places.length} địa điểm.`,
        step: 'places',
      });
    } else if (placeSummary.status === 'waiting') {
      pendingActions.push({
        label: 'Chưa có địa điểm nào nhận được lượt thích.',
        step: 'places',
      });
    }
  }

  const handleCopySummary = async () => {
    const res = await copyToClipboard(shareText);
    setCopyFeedback({ target: 'summary', ...res });
  };

  const handleCopyLink = async () => {
    const res = await copyToClipboard(buildInviteLink(room.code));
    setCopyFeedback({ target: 'link', ...res });
  };

  const handleConfirmSubmit = () => {
    const chosenSlotLabel = showTime
      ? effectiveSlotKey && timeSummary.slotStats[effectiveSlotKey]
        ? timeSummary.slotStats[effectiveSlotKey].label
        : 'Chưa chốt khung giờ'
      : null;

    const chosenPlace = showPlaces
      ? room.places.find((p) => p.id === effectivePlaceId) || null
      : null;

    const chosenBudgetSummary = showBudget
      ? budgetSummary.submittedCount > 0
        ? `${budgetSummary.displayText}/người`
        : 'Chưa có ngân sách chung'
      : null;

    const plan: ConfirmedPlan = {
      slotKey: showTime ? effectiveSlotKey : null,
      slotLabel: chosenSlotLabel,
      placeId: chosenPlace?.id || null,
      placeName: showPlaces ? chosenPlace?.name || 'Chưa chốt địa điểm' : null,
      budgetSummary: chosenBudgetSummary,
      confirmedAt: new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      confirmedBy: currentMember.nickname,
    };
    onConfirmPlan(plan);
  };

  const summaryGridClass =
    activeFeatureCount === 1
      ? 'grid-cols-1'
      : activeFeatureCount === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-3';

  const confirmedHeadline =
    room.confirmedPlan?.placeName ||
    room.confirmedPlan?.slotLabel ||
    room.confirmedPlan?.budgetSummary ||
    room.title;

  const confirmedDetailParts: string[] = [];
  if (showTime && room.confirmedPlan?.slotLabel) {
    confirmedDetailParts.push(`Thời gian: ${room.confirmedPlan.slotLabel}`);
  }
  if (showBudget && room.confirmedPlan?.budgetSummary) {
    confirmedDetailParts.push(`Ngân sách đề xuất: ${room.confirmedPlan.budgetSummary}`);
  }
  if (showPlaces && room.confirmedPlan?.placeName && confirmedHeadline !== room.confirmedPlan.placeName) {
    confirmedDetailParts.push(`Địa điểm: ${room.confirmedPlan.placeName}`);
  }

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <p className="text-xs font-semibold text-orange-600">
          Bước {stepNumber} · Bảng tổng hợp kết quả · {completedMembers}/{totalMembers} đã hoàn
          thành
          {room.isDemo ? ' · Dữ liệu minh họa' : ''}
        </p>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          {room.title}
        </h2>
        <p className="text-sm text-slate-600">
          {room.area} · {formatRoomActivities(room)}
        </p>
      </div>

      {/* Confirmed Banner */}
      {room.confirmedPlan && (
        <div className="rounded-3xl bg-emerald-900 text-white p-5 sm:p-6 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-300 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-emerald-200">
                  Đã xác nhận chốt kèo bởi {room.confirmedPlan.confirmedBy} lúc{' '}
                  {room.confirmedPlan.confirmedAt}
                </p>
                <h3 className="text-xl sm:text-2xl font-extrabold">{confirmedHeadline}</h3>
              </div>
            </div>

            {currentMember.isHost && (
              <button
                type="button"
                onClick={onClearConfirmedPlan}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Mở lại để điều chỉnh
              </button>
            )}
          </div>

          {confirmedDetailParts.length > 0 && (
            <p className="text-sm text-emerald-100">{confirmedDetailParts.join(' · ')}</p>
          )}
        </div>
      )}

      {/* Next Steps Callout when data is still incomplete */}
      {pendingActions.length > 0 && !room.confirmedPlan && (
        <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Còn thiếu phản hồi</span>
          </div>
          <ul className="space-y-2">
            {pendingActions.map((item, idx) => (
              <li
                key={idx}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm text-amber-900"
              >
                <span>{item.label}</span>
                {!room.isLocked && (
                  <button
                    type="button"
                    onClick={() => onJumpToStep(item.step)}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-amber-300 text-amber-950 text-xs font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap self-start sm:self-auto"
                  >
                    Đi tới bước này
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Adaptive Summary Cards (Strictly hides disabled modules) */}
      <div className={`grid ${summaryGridClass} gap-4`}>
        {/* Card 1: Recommended Time */}
        {showTime && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-orange-600" />
                  Thời gian đề xuất
                </span>
                <span className="font-mono tabular-nums">
                  {timeSummary.submittedCount}/{timeSummary.totalMembers}
                </span>
              </div>

              {timeSummary.status === 'waiting' && (
                <div className="space-y-1">
                  <p className="text-base font-bold text-amber-800">Đang chờ thêm phản hồi</p>
                  <p className="text-xs text-slate-600">{timeSummary.waitingReason}</p>
                </div>
              )}

              {timeSummary.status === 'winner' && timeSummary.topSlots[0] && (
                <div className="space-y-1">
                  <p className="text-lg font-extrabold text-slate-900">
                    {timeSummary.topSlots[0].label}
                  </p>
                  <p className="text-xs text-emerald-700 font-semibold tabular-nums">
                    {timeSummary.topSlots[0].count}/{timeSummary.totalMembers} người rảnh (
                    {timeSummary.topSlots[0].voters.join(', ')})
                  </p>
                </div>
              )}

              {timeSummary.status === 'tie' && (
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-amber-800">
                    Đồng hạng ({timeSummary.maxCount}/{timeSummary.totalMembers} người rảnh)
                  </p>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {timeSummary.topSlots.map((slot) => (
                      <li key={slot.slotKey} className="font-semibold text-slate-900">
                        · {slot.label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {!room.isLocked && (
              <button
                type="button"
                onClick={() => onJumpToStep('time')}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 text-left"
              >
                Chỉnh sửa giờ rảnh của bạn →
              </button>
            )}
          </div>
        )}

        {/* Card 2: Shared Private Budget (NEVER shows individual member budgets) */}
        {showBudget && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Ngân sách chung
                </span>
                <span className="font-mono tabular-nums">
                  {budgetSummary.submittedCount}/{budgetSummary.totalMembers}
                </span>
              </div>

              <p className="text-2xl font-mono font-extrabold text-slate-900 tabular-nums">
                {budgetSummary.submittedCount > 0 ? budgetSummary.displayText : 'Chưa có dữ liệu'}
              </p>
              <p className="text-xs text-slate-600">
                {budgetSummary.submittedCount > 0 ? 'mỗi người · ' : ''}
                Dựa trên{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {budgetSummary.submittedCount}/{budgetSummary.totalMembers}
                </strong>{' '}
                phản hồi
              </p>
            </div>

            {!room.isLocked && (
              <button
                type="button"
                onClick={() => onJumpToStep('budget')}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 text-left"
              >
                Cập nhật ngân sách của bạn →
              </button>
            )}
          </div>
        )}

        {/* Card 3: Leading Venue */}
        {showPlaces && (
          <div className="bg-white rounded-3xl border border-slate-200 p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-sky-700" />
                  Địa điểm dẫn đầu
                </span>
                <span className="font-mono tabular-nums">
                  {placeSummary.votedMemberCount}/{placeSummary.totalMembers} đã chọn
                </span>
              </div>

              {placeSummary.status === 'waiting' && (
                <div className="space-y-1">
                  <p className="text-base font-bold text-amber-800">Chưa có lượt thích nào</p>
                  <p className="text-xs text-slate-600">
                    Các thành viên chưa chọn thích địa điểm nào.
                  </p>
                </div>
              )}

              {placeSummary.status === 'winner' && placeSummary.leaders[0] && (
                <div className="space-y-1">
                  <p className="text-lg font-extrabold text-slate-900 leading-snug">
                    {placeSummary.leaders[0].place.name}
                  </p>
                  <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                    {placeSummary.leaders[0].likes} lượt thích ·{' '}
                    {formatPriceRange(
                      placeSummary.leaders[0].place.priceMin,
                      placeSummary.leaders[0].place.priceMax
                    )}
                  </p>
                </div>
              )}

              {placeSummary.status === 'tie' && (
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-amber-800">
                    Đồng hạng #1 ({placeSummary.topLikes} lượt thích)
                  </p>
                  <ul className="space-y-1 text-xs text-slate-700">
                    {placeSummary.leaders.map((item) => (
                      <li key={item.place.id} className="font-semibold text-slate-900">
                        · {item.place.name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {!room.isLocked && (
              <button
                type="button"
                onClick={() => onJumpToStep('places')}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 text-left"
              >
                Xem / đổi bình chọn địa điểm →
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Dashboard Content: 2-Column with Places Leaderboard OR Balanced 2-Column when Places is off */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {showPlaces && (
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900">Xếp hạng địa điểm</h3>
              <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                {room.places.length} địa điểm
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {placeSummary.ranked.map((item) => (
                <div
                  key={item.place.id}
                  className="py-4 first:pt-1 last:pb-1 flex items-start gap-3.5 sm:gap-4"
                >
                  <div className="w-20 h-16 sm:w-24 sm:h-[72px] rounded-2xl overflow-hidden bg-slate-100 shrink-0">
                    <PlaceImage place={item.place} className="w-full h-full" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span
                          className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                            item.rank === 1 && item.likes > 0
                              ? 'text-orange-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.likes === 0
                            ? 'Chưa có thích'
                            : item.isTiedRank
                              ? `Đồng hạng #${item.rank}`
                              : `#${item.rank}`}
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                          {item.place.name}
                        </h4>
                      </div>

                      <span className="inline-flex items-center gap-1 text-sm font-mono font-bold text-slate-900 tabular-nums shrink-0">
                        <Heart
                          className={`w-4 h-4 ${
                            item.likes > 0 ? 'text-orange-600 fill-orange-600' : 'text-slate-300'
                          }`}
                        />
                        {item.likes}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      {item.place.category} · {item.place.area} ·{' '}
                      <span className="font-mono font-medium text-slate-800 tabular-nums">
                        {formatPriceRange(item.place.priceMin, item.place.priceMax)}
                      </span>
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="text-slate-500 tabular-nums">
                        {item.likes} thích · {item.skips} bỏ qua
                        {item.unvoted > 0 ? ` · ${item.unvoted} chưa chọn` : ''}
                      </span>

                      {showBudget && item.budgetFit === 'fit' && (
                        <span className="font-semibold text-emerald-700">Phù hợp ngân sách chung</span>
                      )}
                      {showBudget && item.budgetFit === 'stretch' && (
                        <span className="font-semibold text-amber-700">Sát ngưỡng chung</span>
                      )}
                      {showBudget && item.budgetFit === 'over' && (
                        <span className="font-semibold text-rose-700">Cao hơn ngưỡng chung</span>
                      )}

                      <a
                        href={item.place.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-orange-600 hover:text-orange-700"
                      >
                        <span>Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Share Summary + Member Progress + Host Controls */}
        <div
          className={
            showPlaces
              ? 'lg:col-span-5 space-y-5'
              : 'lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
          }
        >
          {/* Copyable Summary Box */}
          <div
            className={`bg-white rounded-3xl border border-slate-200 p-5 space-y-4 ${
              showPlaces ? '' : 'lg:col-span-6'
            }`}
          >
            <h3 className="text-base font-bold text-slate-900">Tóm tắt chia sẻ</h3>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-xs sm:text-sm text-slate-800 leading-relaxed select-all">
              {shareText}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleCopySummary}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                {copyFeedback?.target === 'summary' && copyFeedback.ok ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Sao chép tóm tắt</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                {copyFeedback?.target === 'link' && copyFeedback.ok ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Link mời</span>
              </button>
            </div>

            {copyFeedback && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  copyFeedback.ok ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {copyFeedback.message}
              </p>
            )}
          </div>

          <div className={showPlaces ? 'space-y-5' : 'lg:col-span-6 space-y-5'}>
            {/* Member Progress List (STRICTLY NO BUDGET NUMBERS SHOWN!) */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-500" />
                  Tiến độ thành viên
                </h3>
                <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                  {completedMembers}/{totalMembers} xong hết
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {room.members.map((member) => {
                  const timeDone = member.availableSlots.length > 0;
                  const budgetDone =
                    member.privateBudgetVnd !== null && member.privateBudgetVnd > 0;
                  const votedPlaces = Object.keys(member.placeVotes).length;

                  const inlineStatuses: Array<{ key: string; label: string; done: boolean }> = [];
                  if (showTime) {
                    inlineStatuses.push({
                      key: 'time',
                      label: `Giờ ${timeDone ? '✓' : '—'}`,
                      done: timeDone,
                    });
                  }
                  if (showBudget) {
                    inlineStatuses.push({
                      key: 'budget',
                      label: `Ngân sách ${budgetDone ? '✓' : '—'}`,
                      done: budgetDone,
                    });
                  }

                  return (
                    <div
                      key={member.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {member.nickname}
                          {member.id === currentMember.id ? ' (Bạn)' : ''}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {member.isHost ? 'Người tạo phòng' : 'Thành viên'}
                          {member.isDemoSample ? ' · Mẫu' : ''}
                        </p>
                      </div>

                      <div className="text-right text-[11px] text-slate-600 space-y-0.5 shrink-0 tabular-nums">
                        {inlineStatuses.length > 0 && (
                          <p>
                            {inlineStatuses.map((st, idx) => (
                              <span key={st.key}>
                                {idx > 0 ? ' · ' : ''}
                                <span
                                  className={
                                    st.done ? 'text-emerald-700 font-medium' : 'text-slate-400'
                                  }
                                >
                                  {st.label}
                                </span>
                              </span>
                            ))}
                          </p>
                        )}
                        {showPlaces && (
                          <p
                            className={
                              votedPlaces >= room.places.length
                                ? 'text-emerald-700 font-medium'
                                : 'text-slate-500'
                            }
                          >
                            Địa điểm {votedPlaces}/{room.places.length}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Host Controls: Lock & Confirm Plan */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Khóa bình chọn & chốt kèo
                </h3>
                {!currentMember.isHost && (
                  <p className="text-xs text-slate-500">Chỉ người tạo phòng mới thao tác được.</p>
                )}
              </div>

              {currentMember.isHost ? (
                <div className="space-y-4">
                  {/* Explicit pickers strictly for enabled modules */}
                  {!room.confirmedPlan &&
                    ((showTime && timeSummary.topSlots.length > 0) || showPlaces) && (
                      <div className="space-y-3 rounded-2xl bg-slate-50 border border-slate-200 p-4">
                        {showTime && timeSummary.topSlots.length > 0 && (
                          <div className="space-y-1.5">
                            <label
                              htmlFor="confirm-slot-select"
                              className="block text-xs font-semibold text-slate-700"
                            >
                              {timeSummary.status === 'tie'
                                ? 'Chọn 1 khung giờ trong các khung đồng hạng:'
                                : 'Khung giờ xác nhận:'}
                            </label>
                            <select
                              id="confirm-slot-select"
                              value={effectiveSlotKey || ''}
                              onChange={(e) => setSelectedConfirmSlot(e.target.value)}
                              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                            >
                              {timeSummary.topSlots.map((slot) => (
                                <option key={slot.slotKey} value={slot.slotKey}>
                                  {slot.label} ({slot.count}/{timeSummary.totalMembers} người rảnh)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {showPlaces && (
                          <div className="space-y-1.5">
                            <label
                              htmlFor="confirm-place-select"
                              className="block text-xs font-semibold text-slate-700"
                            >
                              {placeSummary.status === 'tie'
                                ? 'Chọn 1 địa điểm trong các quán đồng hạng:'
                                : 'Địa điểm xác nhận:'}
                            </label>
                            <select
                              id="confirm-place-select"
                              value={effectivePlaceId || ''}
                              onChange={(e) => setSelectedConfirmPlace(e.target.value)}
                              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                            >
                              {placeSummary.ranked.map((item) => (
                                <option key={item.place.id} value={item.place.id}>
                                  {item.place.name} ({item.likes} lượt thích)
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={onToggleLock}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      {room.isLocked ? (
                        <>
                          <Unlock className="w-4 h-4" />
                          <span>Mở khóa bình chọn</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4" />
                          <span>Khóa bình chọn</span>
                        </>
                      )}
                    </button>

                    {!room.confirmedPlan && (
                      <button
                        type="button"
                        onClick={handleConfirmSubmit}
                        className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-emerald-800 active:scale-[0.98] transition-all whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Xác nhận chốt kèo</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                hostMember &&
                onSwitchToHost && (
                  <button
                    type="button"
                    onClick={onSwitchToHost}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold transition-colors"
                  >
                    Thử vai trò Người tạo phòng ({hostMember.nickname}) để khóa & chốt kèo
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
