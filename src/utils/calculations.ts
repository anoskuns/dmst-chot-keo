import {
  PlaceOption,
  RoomData,
  RoomDay,
  RoomStepId,
  TimePeriod,
  TimePeriodId,
} from '../types/room';

export const TIME_PERIODS: TimePeriod[] = [
  { id: 'sang', label: 'Sáng', range: '08:00 – 11:30' },
  { id: 'trua', label: 'Trưa', range: '11:30 – 13:30' },
  { id: 'chieu', label: 'Chiều', range: '13:30 – 17:30' },
  { id: 'toi', label: 'Tối', range: '17:30 – 22:00' },
];

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

export function formatNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('vi-VN');
}

export function parseVndInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits);
}

export function formatPriceRange(min: number, max: number): string {
  return `${min.toLocaleString('vi-VN')} – ${max.toLocaleString('vi-VN')} ₫/người`;
}

export function formatRoomActivities(room: RoomData): string {
  const list =
    Array.isArray(room.activities) && room.activities.length > 0
      ? room.activities
      : [room.activity];
  return list.join(' · ');
}

export function getEnabledSteps(room: RoomData): RoomStepId[] {
  const steps: RoomStepId[] = [];
  if (room.features.time) steps.push('time');
  if (room.features.budget) steps.push('budget');
  if (room.features.places) steps.push('places');
  steps.push('results');
  if (room.enableTripPlanner && (room.confirmedPlan || room.tripPlanner)) {
    steps.push('planner');
  }
  return steps;
}

export function getStepLabel(step: RoomStepId): string {
  switch (step) {
    case 'time':
      return 'Chọn thời gian';
    case 'budget':
      return 'Ngân sách riêng tư';
    case 'places':
      return 'Bình chọn địa điểm';
    case 'results':
      return 'Bảng kết quả';
    case 'planner':
      return 'Lập lịch trình';
  }
}

export function makeSlotKey(dateIso: string, periodId: TimePeriodId): string {
  return `${dateIso}_${periodId}`;
}

export function buildRoomDays(startDateIso: string, numDays: number): RoomDay[] {
  const safeCount = Math.max(1, Math.min(14, numDays));
  const [y, m, d] = startDateIso.split('-').map(Number);
  const base = new Date(y, (m || 1) - 1, d || 1);
  const shortWeekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const fullWeekdays = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

  const days: RoomDay[] = [];
  for (let i = 0; i < safeCount; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const dow = dt.getDay();
    days.push({
      dateIso: `${yyyy}-${mm}-${dd}`,
      shortWeekday: shortWeekdays[dow],
      shortDate: `${dd}/${mm}`,
      fullLabel: `${fullWeekdays[dow]}, ${dd}/${mm}`,
    });
  }
  return days;
}

export function getSlotLabel(room: RoomData, slotKey: string): string {
  const [dateIso, periodId] = slotKey.split('_');
  const day = room.days.find((d) => d.dateIso === dateIso);
  const period = TIME_PERIODS.find((p) => p.id === periodId);
  if (!day || !period) return slotKey;
  return `${period.label} ${day.fullLabel}`;
}

export interface SlotStat {
  slotKey: string;
  dateIso: string;
  periodId: TimePeriodId;
  label: string;
  count: number;
  voters: string[];
}

export interface TimeSummary {
  enabled: boolean;
  submittedCount: number;
  totalMembers: number;
  slotStats: Record<string, SlotStat>;
  maxCount: number;
  topSlots: SlotStat[];
  status: 'disabled' | 'waiting' | 'winner' | 'tie';
  waitingReason?: string;
}

export function calculateTimeSummary(room: RoomData): TimeSummary {
  const totalMembers = room.members.length;
  if (!room.features.time) {
    return {
      enabled: false,
      submittedCount: 0,
      totalMembers,
      slotStats: {},
      maxCount: 0,
      topSlots: [],
      status: 'disabled',
    };
  }

  const submittedMembers = room.members.filter(
    (m) => m.hasSubmittedTime || m.availableSlots.length > 0
  );
  const submittedCount = submittedMembers.length;

  const slotStats: Record<string, SlotStat> = {};
  for (const day of room.days) {
    for (const period of TIME_PERIODS) {
      const key = makeSlotKey(day.dateIso, period.id);
      const voters = room.members
        .filter((m) => m.availableSlots.includes(key))
        .map((m) => m.nickname);
      slotStats[key] = {
        slotKey: key,
        dateIso: day.dateIso,
        periodId: period.id,
        label: `${period.label} ${day.fullLabel}`,
        count: voters.length,
        voters,
      };
    }
  }

  const allStats = Object.values(slotStats);
  const maxCount = allStats.reduce((max, s) => Math.max(max, s.count), 0);
  const topSlots = maxCount > 0 ? allStats.filter((s) => s.count === maxCount) : [];

  if (submittedCount === 0 || maxCount === 0) {
    return {
      enabled: true,
      submittedCount,
      totalMembers,
      slotStats,
      maxCount,
      topSlots: [],
      status: 'waiting',
      waitingReason: 'Chưa có thành viên nào chọn khung giờ rảnh.',
    };
  }

  if (totalMembers >= 2 && submittedCount < 2) {
    return {
      enabled: true,
      submittedCount,
      totalMembers,
      slotStats,
      maxCount,
      topSlots,
      status: 'waiting',
      waitingReason: `Mới có ${submittedCount}/${totalMembers} phản hồi — cần ít nhất 2 người để đề xuất giờ chung.`,
    };
  }

  return {
    enabled: true,
    submittedCount,
    totalMembers,
    slotStats,
    maxCount,
    topSlots,
    status: topSlots.length > 1 ? 'tie' : 'winner',
  };
}

export interface BudgetSummary {
  enabled: boolean;
  submittedCount: number;
  totalMembers: number;
  /** Strictly aggregated shared ceiling (floored to 50.000 VND). Never exposes individual values. */
  sharedCeilingVnd: number | null;
  isBelowMinimumStep: boolean;
  displayText: string;
  status: 'disabled' | 'empty' | 'partial' | 'ready';
}

export function calculateBudgetSummary(room: RoomData): BudgetSummary {
  const totalMembers = room.members.length;
  if (!room.features.budget) {
    return {
      enabled: false,
      submittedCount: 0,
      totalMembers,
      sharedCeilingVnd: null,
      isBelowMinimumStep: false,
      displayText: '',
      status: 'disabled',
    };
  }

  const submittedValues = room.members
    .map((m) => m.privateBudgetVnd)
    .filter((v): v is number => typeof v === 'number' && v > 0);

  const submittedCount = submittedValues.length;
  if (submittedCount === 0) {
    return {
      enabled: true,
      submittedCount: 0,
      totalMembers,
      sharedCeilingVnd: null,
      isBelowMinimumStep: false,
      displayText: 'Chưa có dữ liệu',
      status: 'empty',
    };
  }

  const lowestCeiling = Math.min(...submittedValues);
  const floored = Math.floor(lowestCeiling / 50000) * 50000;
  const isBelowMinimumStep = floored < 50000;

  return {
    enabled: true,
    submittedCount,
    totalMembers,
    sharedCeilingVnd: floored,
    isBelowMinimumStep,
    displayText: isBelowMinimumStep ? 'Dưới 50.000 ₫' : formatVnd(floored),
    status: submittedCount < totalMembers ? 'partial' : 'ready',
  };
}

export interface RankedPlace {
  place: PlaceOption;
  likes: number;
  skips: number;
  unvoted: number;
  rank: number;
  isTiedRank: boolean;
  budgetFit: 'fit' | 'stretch' | 'over' | 'unknown';
}

export interface PlaceSummary {
  enabled: boolean;
  votedMemberCount: number;
  completedMemberCount: number;
  totalMembers: number;
  ranked: RankedPlace[];
  topLikes: number;
  leaders: RankedPlace[];
  status: 'disabled' | 'waiting' | 'winner' | 'tie';
}

export function calculatePlaceSummary(
  room: RoomData,
  budgetSummary: BudgetSummary
): PlaceSummary {
  const totalMembers = room.members.length;
  if (!room.features.places) {
    return {
      enabled: false,
      votedMemberCount: 0,
      completedMemberCount: 0,
      totalMembers,
      ranked: [],
      topLikes: 0,
      leaders: [],
      status: 'disabled',
    };
  }

  const totalPlaces = room.places.length;

  const votedMemberCount = room.members.filter(
    (m) => Object.keys(m.placeVotes).length > 0
  ).length;
  const completedMemberCount = room.members.filter(
    (m) => Object.keys(m.placeVotes).length >= totalPlaces
  ).length;

  const rawItems = room.places.map((place) => {
    let likes = 0;
    let skips = 0;
    let unvoted = 0;

    for (const member of room.members) {
      const vote = member.placeVotes[place.id];
      if (vote === 'like') likes += 1;
      else if (vote === 'skip') skips += 1;
      else unvoted += 1;
    }

    let budgetFit: RankedPlace['budgetFit'] = 'unknown';
    if (budgetSummary.enabled && budgetSummary.sharedCeilingVnd !== null) {
      if (budgetSummary.isBelowMinimumStep) {
        budgetFit = 'over';
      } else if (place.priceMax <= budgetSummary.sharedCeilingVnd) {
        budgetFit = 'fit';
      } else if (place.priceMin <= budgetSummary.sharedCeilingVnd) {
        budgetFit = 'stretch';
      } else {
        budgetFit = 'over';
      }
    }

    return {
      place,
      likes,
      skips,
      unvoted,
      budgetFit,
    };
  });

  rawItems.sort((a, b) => {
    if (b.likes !== a.likes) return b.likes - a.likes;
    return a.place.priceMin - b.place.priceMin;
  });

  const likeFreq = new Map<number, number>();
  for (const item of rawItems) {
    likeFreq.set(item.likes, (likeFreq.get(item.likes) || 0) + 1);
  }

  let currentRank = 1;
  const ranked: RankedPlace[] = rawItems.map((item, idx) => {
    if (idx > 0 && item.likes < rawItems[idx - 1].likes) {
      currentRank = idx + 1;
    }
    return {
      ...item,
      rank: currentRank,
      isTiedRank: item.likes > 0 && (likeFreq.get(item.likes) || 0) > 1,
    };
  });

  const topLikes = ranked.length > 0 ? ranked[0].likes : 0;
  const leaders = topLikes > 0 ? ranked.filter((r) => r.likes === topLikes) : [];

  let status: PlaceSummary['status'] = 'waiting';
  if (leaders.length === 1) status = 'winner';
  else if (leaders.length > 1) status = 'tie';

  return {
    enabled: true,
    votedMemberCount,
    completedMemberCount,
    totalMembers,
    ranked,
    topLikes,
    leaders,
    status,
  };
}

export function getMemberCompletionCount(room: RoomData): {
  completedMembers: number;
  totalMembers: number;
} {
  const totalMembers = room.members.length;
  const totalPlaces = room.places.length;
  const completedMembers = room.members.filter((m) => {
    const timeOk = !room.features.time || m.availableSlots.length > 0 || m.hasSubmittedTime;
    const budgetOk =
      !room.features.budget || (m.privateBudgetVnd !== null && m.privateBudgetVnd > 0);
    const placesOk =
      !room.features.places || Object.keys(m.placeVotes).length >= totalPlaces;
    return timeOk && budgetOk && placesOk;
  }).length;
  return { completedMembers, totalMembers };
}

export function getConfirmedPlaces(
  plan: RoomData['confirmedPlan']
): Array<{ id: string; name: string; area?: string; googleMapsUrl?: string }> {
  if (!plan) return [];
  if (Array.isArray(plan.selectedPlaces) && plan.selectedPlaces.length > 0) {
    return plan.selectedPlaces.slice(0, 2);
  }
  if (plan.placeId && plan.placeName) {
    return [{ id: plan.placeId, name: plan.placeName }];
  }
  return [];
}

export function getConfirmedSlots(
  plan: RoomData['confirmedPlan']
): Array<{ slotKey: string; label: string }> {
  if (!plan) return [];
  if (Array.isArray(plan.selectedSlots) && plan.selectedSlots.length > 0) {
    return plan.selectedSlots.slice(0, 2);
  }
  if (plan.slotKey && plan.slotLabel) {
    return [{ slotKey: plan.slotKey, label: plan.slotLabel }];
  }
  return [];
}

export function buildShareSummaryText(
  room: RoomData,
  timeSummary: TimeSummary,
  budgetSummary: BudgetSummary,
  placeSummary: PlaceSummary
): string {
  const confirmedSlots = getConfirmedSlots(room.confirmedPlan);
  const confirmedPlaces = getConfirmedPlaces(room.confirmedPlan);
  const isConfirmed = Boolean(room.confirmedPlan);
  const lines: string[] = [];

  lines.push(isConfirmed ? `🎉 CHỐT KÈO: ${room.title}` : `📌 CẬP NHẬT KÈO: ${room.title}`);
  lines.push('━━━━━━━━━━━━━━━━━━');

  if (room.area) {
    lines.push(`📍 Khu vực: ${room.area}`);
  }

  if (room.features.time) {
    let timeText = 'Chưa chốt (chờ thêm phản hồi)';
    if (confirmedSlots.length > 0) {
      timeText = confirmedSlots.map((s) => s.label).join(' & ');
    } else if (room.confirmedPlan?.slotLabel) {
      timeText = room.confirmedPlan.slotLabel;
    } else if (timeSummary.status === 'winner' && timeSummary.topSlots[0]) {
      timeText = `${timeSummary.topSlots[0].label} (${timeSummary.topSlots[0].count}/${timeSummary.totalMembers} bạn rảnh)`;
    } else if (timeSummary.status === 'tie' && timeSummary.topSlots.length > 1) {
      timeText = `Đang đồng hạng: ${timeSummary.topSlots.map((s) => s.label).join(' / ')}`;
    }
    lines.push(`🗓️ Thời gian: ${timeText}`);
  }

  if (room.features.budget) {
    let budgetText = 'Chưa đủ phản hồi';
    if (budgetSummary.submittedCount > 0) {
      budgetText = `${budgetSummary.displayText}/người (${budgetSummary.submittedCount}/${budgetSummary.totalMembers} đã nhập)`;
    }
    lines.push(`💰 Ngân sách chung: ${budgetText}`);
  }

  if (room.features.places) {
    if (confirmedPlaces.length > 0) {
      lines.push(
        confirmedPlaces.length > 1
          ? `🏠 Địa điểm đã chốt (${confirmedPlaces.length} lựa chọn):`
          : '🏠 Địa điểm đã chốt:'
      );
      for (const choice of confirmedPlaces) {
        const matchedPlace = room.places.find((p) => p.id === choice.id);
        const mapsUrl = choice.googleMapsUrl || matchedPlace?.googleMapsUrl;
        lines.push(`   • ${choice.name}`);
        if (mapsUrl) {
          lines.push(`     🗺️ Maps: ${mapsUrl}`);
        }
      }
    } else if (room.confirmedPlan?.placeName) {
      lines.push(`🏠 Địa điểm đã chốt: ${room.confirmedPlan.placeName}`);
    } else if (placeSummary.status === 'winner' && placeSummary.leaders[0]) {
      const top = placeSummary.leaders[0];
      lines.push(`🏆 Đang dẫn đầu: ${top.place.name} (${top.likes} lượt thích)`);
      if (top.place.googleMapsUrl) {
        lines.push(`   🗺️ Maps: ${top.place.googleMapsUrl}`);
      }
    } else if (placeSummary.status === 'tie' && placeSummary.leaders.length > 1) {
      lines.push(
        `⚖️ Đang đồng hạng (${placeSummary.topLikes} lượt thích): ${placeSummary.leaders
          .map((l) => l.place.name)
          .join(' & ')}`
      );
    } else {
      lines.push('🏠 Địa điểm: Chưa có lượt bình chọn');
    }
  }

  if (room.members.length > 0) {
    const names = room.members
      .map((m) => m.nickname.trim())
      .filter(Boolean)
      .slice(0, 12);
    const suffix =
      room.members.length > names.length ? ` +${room.members.length - names.length} bạn` : '';
    lines.push(`👥 Tham gia (${room.members.length}): ${names.join(', ')}${suffix}`);
  }

  if (room.confirmedPlan?.confirmedBy) {
    const timeSuffix = room.confirmedPlan.confirmedAt ? ` lúc ${room.confirmedPlan.confirmedAt}` : '';
    lines.push(`✅ Chốt bởi: ${room.confirmedPlan.confirmedBy}${timeSuffix}`);
  }

  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push(`🔗 Xem phòng: ${buildInviteLink(room.code)}`);

  return lines.join('\n');
}

export function buildInviteLink(roomCode: string): string {
  const safeCode = encodeURIComponent(roomCode.trim().toUpperCase());
  if (typeof window === 'undefined') return `https://chotkeo.app/room/${safeCode}`;
  return `${window.location.origin}/room/${safeCode}`;
}

export async function shareInviteLink(params: {
  title: string;
  roomCode: string;
  area?: string;
}): Promise<{ ok: boolean; shared: boolean; message: string }> {
  const url = buildInviteLink(params.roomCode);
  const text = `Cùng quẹt chọn địa điểm & chốt kèo "${params.title}"${params.area ? ` tại ${params.area}` : ''} (Mã phòng: ${params.roomCode})`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `Chốt Kèo — ${params.title}`,
        text,
        url,
      });
      return { ok: true, shared: true, message: 'Đã mở hộp thoại chia sẻ.' };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: true, shared: false, message: '' };
      }
    }
  }

  const copied = await copyToClipboard(url);
  return { ok: copied.ok, shared: false, message: copied.message };
}

export function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('room=') || trimmed.includes('/room/')) {
      const normalized = trimmed.startsWith('http')
        ? trimmed
        : `https://example.com/${trimmed.replace(/^\/+/, '')}`;
      const url = new URL(normalized);
      const pathMatch = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{2,32})\/?$/i);
      if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]).trim().toUpperCase();
      const fromQuery = url.searchParams.get('room');
      if (fromQuery) return fromQuery.trim().toUpperCase();
    }
  } catch {
    // Fallback to raw code
  }
  return trimmed.toUpperCase();
}

export async function copyToClipboard(text: string): Promise<{ ok: boolean; message: string }> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return { ok: true, message: 'Đã sao chép vào bộ nhớ tạm.' };
    }
  } catch {
    // Try textarea fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (copied) {
      return { ok: true, message: 'Đã sao chép vào bộ nhớ tạm.' };
    }
  } catch {
    // Handled below
  }

  return {
    ok: false,
    message: 'Trình duyệt chặn sao chép tự động. Bạn hãy bôi đen nội dung để sao chép thủ công.',
  };
}
