import { buildGoogleMapsSearchUrl } from '../data/demoData';
import {
  ActivityType,
  DaySessionId,
  ExpenseCategoryId,
  ItineraryItem,
  PackingCategoryId,
  PackingItem,
  PlannerPlaceEntry,
  RoomData,
  RoomDay,
  TripExpenseItem,
  TripPlannerData,
  TripTaskItem,
} from '../types/room';
import {
  calculateBudgetSummary,
  calculatePlaceSummary,
  formatVnd,
} from './calculations';

export const DAY_SESSIONS: Array<{
  id: DaySessionId;
  label: string;
  range: string;
  defaultStart: string;
  defaultEnd: string;
}> = [
  { id: 'sang', label: 'Buổi sáng', range: '07:00 – 11:30', defaultStart: '08:30', defaultEnd: '10:30' },
  { id: 'trua', label: 'Buổi trưa', range: '11:30 – 13:30', defaultStart: '11:45', defaultEnd: '13:15' },
  { id: 'chieu', label: 'Buổi chiều', range: '13:30 – 17:30', defaultStart: '14:30', defaultEnd: '16:30' },
  { id: 'toi', label: 'Buổi tối', range: '17:30 – 22:30', defaultStart: '18:30', defaultEnd: '20:30' },
];

export const PACKING_CATEGORIES: Array<{
  id: PackingCategoryId;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  { id: 'personal', label: 'Cá nhân', shortLabel: 'Cá nhân', hint: 'Quần áo, giấy tờ, vệ sinh' },
  { id: 'devices', label: 'Thiết bị', shortLabel: 'Thiết bị', hint: 'Sạc, pin dự phòng, máy ảnh' },
  { id: 'shared', label: 'Đồ chung', shortLabel: 'Đồ chung', hint: 'Sơ cứu, khăn giấy, giải trí' },
  { id: 'specialized', label: 'Theo điểm đến', shortLabel: 'Điểm đến', hint: 'Thời tiết, biển, dã ngoại' },
];

export interface QuickPackingOption {
  name: string;
  category: PackingCategoryId;
  defaultQty?: number;
  tags?: Array<'cold' | 'beach' | 'outdoor'>;
}

export const PACKING_QUICK_CATALOG: QuickPackingOption[] = [
  // Cá nhân
  { name: 'CCCD / Bằng lái', category: 'personal' },
  { name: 'Quần áo', category: 'personal', defaultQty: 2 },
  { name: 'Đồ vệ sinh cá nhân', category: 'personal' },
  { name: 'Thuốc cá nhân', category: 'personal' },
  { name: 'Khăn mặt', category: 'personal' },
  { name: 'Kính mát', category: 'personal' },
  { name: 'Mũ / Nón', category: 'personal' },
  { name: 'Áo khoác nhẹ', category: 'personal' },

  // Thiết bị
  { name: 'Sạc điện thoại', category: 'devices' },
  { name: 'Sạc dự phòng', category: 'devices' },
  { name: 'Tai nghe', category: 'devices' },
  { name: 'Máy ảnh', category: 'devices' },
  { name: 'Ổ cắm đa năng', category: 'devices' },
  { name: 'Gậy chụp ảnh', category: 'devices' },

  // Đồ chung
  { name: 'Túi sơ cứu', category: 'shared' },
  { name: 'Khăn giấy ướt', category: 'shared', defaultQty: 2 },
  { name: 'Nước & snack', category: 'shared', defaultQty: 2 },
  { name: 'Loa Bluetooth', category: 'shared' },
  { name: 'Bộ bài / Boardgame', category: 'shared' },
  { name: 'Túi đựng rác', category: 'shared' },

  // Theo điểm đến
  { name: 'Áo khoác ấm', category: 'specialized', tags: ['cold'] },
  { name: 'Ô / Áo mưa', category: 'specialized', tags: ['cold', 'outdoor'] },
  { name: 'Đồ bơi', category: 'specialized', tags: ['beach'] },
  { name: 'Kem chống nắng', category: 'specialized', tags: ['beach', 'outdoor'] },
  { name: 'Giày thể thao', category: 'specialized', tags: ['outdoor', 'cold'] },
  { name: 'Dép đi biển', category: 'specialized', tags: ['beach'] },
  { name: 'Xịt chống muỗi', category: 'specialized', tags: ['outdoor'] },
  { name: 'Đèn pin mini', category: 'specialized', tags: ['outdoor'] },
];

export const EXPENSE_CATEGORIES: Array<{
  id: ExpenseCategoryId;
  label: string;
}> = [
  { id: 'transport', label: 'Di chuyển' },
  { id: 'lodging', label: 'Lưu trú' },
  { id: 'food', label: 'Ăn uống' },
  { id: 'tickets', label: 'Vé tham quan' },
  { id: 'shopping', label: 'Mua sắm' },
  { id: 'other', label: 'Chi phí khác' },
];

export const CUSTOM_ACTIVITY_PRESETS: Array<{
  title: string;
  session: DaySessionId;
  startTime: string;
  endTime: string;
  note: string;
}> = [
  {
    title: 'Tập trung & khởi hành',
    session: 'sang',
    startTime: '07:30',
    endTime: '08:30',
    note: 'Kiểm tra đủ hành lý và giấy tờ trước khi xuất phát.',
  },
  {
    title: 'Nhận phòng khách sạn / homestay',
    session: 'chieu',
    startTime: '14:00',
    endTime: '14:45',
    note: 'Gửi hành lý, nhận chìa khóa phòng và nghỉ ngắn.',
  },
  {
    title: 'Nghỉ ngơi & thay đồ',
    session: 'chieu',
    startTime: '16:30',
    endTime: '17:30',
    note: 'Sạc pin điện thoại, chuẩn bị cho buổi tối.',
  },
  {
    title: 'Ăn uống tự do / dạo phố',
    session: 'toi',
    startTime: '19:30',
    endTime: '21:30',
    note: 'Khám phá món địa phương quanh khu vực lưu trú.',
  },
  {
    title: 'Trả phòng & di chuyển về',
    session: 'trua',
    startTime: '11:30',
    endTime: '12:30',
    note: 'Kiểm tra kỹ đồ cá nhân và sạc trước khi rời phòng.',
  },
];

export function buildPlannerDays(departureDateIso: string, numDays: number): Array<RoomDay & { dayNumber: number }> {
  const safeCount = Math.max(1, Math.min(14, Math.round(numDays || 1)));
  const [y, m, d] = (departureDateIso || '2026-12-04').split('-').map(Number);
  const base = new Date(y || 2026, (m || 12) - 1, d || 4);
  const shortWeekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const fullWeekdays = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

  const list: Array<RoomDay & { dayNumber: number }> = [];
  for (let i = 0; i < safeCount; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const dow = dt.getDay();
    list.push({
      dayNumber: i + 1,
      dateIso: `${yyyy}-${mm}-${dd}`,
      shortWeekday: shortWeekdays[dow],
      shortDate: `${dd}/${mm}`,
      fullLabel: `${fullWeekdays[dow]}, ${dd}/${mm}`,
    });
  }
  return list;
}

export function formatTripDurationLabel(numDays: number): string {
  if (numDays <= 1) return 'Trong ngày (1 ngày)';
  return `${numDays} ngày ${numDays - 1} đêm`;
}

export function timeToMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function calculateDurationMin(startTime: string, endTime: string): number {
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  if (s === null || e === null || e <= s) return 60;
  return e - s;
}

export interface ScheduleWarning {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  itemIds: string[];
}

export function detectDayScheduleWarnings(dayItems: ItineraryItem[]): ScheduleWarning[] {
  const timed = dayItems
    .map((item) => ({
      item,
      start: timeToMinutes(item.startTime),
      end: timeToMinutes(item.endTime),
    }))
    .filter((x): x is { item: ItineraryItem; start: number; end: number } => x.start !== null && x.end !== null)
    .sort((a, b) => a.start - b.start);

  const warnings: ScheduleWarning[] = [];

  for (const entry of timed) {
    if (entry.end <= entry.start) {
      warnings.push({
        id: `invalid-${entry.item.id}`,
        severity: 'error',
        message: `“${entry.item.title}” có giờ kết thúc (${entry.item.endTime}) sớm hơn hoặc bằng giờ bắt đầu (${entry.item.startTime}).`,
        itemIds: [entry.item.id],
      });
    }
  }

  for (let i = 0; i < timed.length - 1; i++) {
    const curr = timed[i];
    const next = timed[i + 1];
    if (curr.end > next.start) {
      warnings.push({
        id: `overlap-${curr.item.id}-${next.item.id}`,
        severity: 'error',
        message: `Trùng khung giờ: “${curr.item.title}” (${curr.item.startTime}–${curr.item.endTime}) giao với “${next.item.title}” (${next.item.startTime}–${next.item.endTime}).`,
        itemIds: [curr.item.id, next.item.id],
      });
    } else {
      const gap = next.start - curr.end;
      const addrA = curr.item.address.trim().toLowerCase();
      const addrB = next.item.address.trim().toLowerCase();
      if (gap < 15 && addrA && addrB && addrA !== addrB) {
        warnings.push({
          id: `tight-${curr.item.id}-${next.item.id}`,
          severity: 'warning',
          message: `Thời gian di chuyển khá gấp (${gap} phút) giữa “${curr.item.title}” và “${next.item.title}”. Nên chừa thêm 15–30 phút.`,
          itemIds: [curr.item.id, next.item.id],
        });
      }
    }
  }

  return warnings;
}

export function generateSuggestedPackingList(
  area: string,
  numDays: number,
  activities: ActivityType[],
  defaultAssignee = ''
): PackingItem[] {
  const areaLower = area.toLowerCase();
  const isCold = areaLower.includes('đà lạt') || areaLower.includes('da lat') || areaLower.includes('sapa');
  const isBeach = areaLower.includes('vũng tàu') || areaLower.includes('vung tau') || areaLower.includes('phú quốc') || areaLower.includes('nha trang') || areaLower.includes('biển');
  const isOutdoor = activities.includes('Dã ngoại/khác');
  const clothesQty = Math.max(1, Math.min(7, numDays));

  const items: Array<Omit<PackingItem, 'id'>> = [
    // Cá nhân
    { name: 'CCCD / Bằng lái', category: 'personal', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },
    { name: 'Quần áo', category: 'personal', quantity: clothesQty, checked: false, assigneeName: defaultAssignee, isSuggested: true },
    { name: 'Đồ vệ sinh cá nhân', category: 'personal', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },
    { name: 'Thuốc cá nhân', category: 'personal', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },

    // Thiết bị
    { name: 'Sạc điện thoại', category: 'devices', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },
    { name: 'Sạc dự phòng', category: 'devices', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },

    // Đồ chung
    { name: 'Túi sơ cứu', category: 'shared', quantity: 1, checked: false, assigneeName: '', isSuggested: true },
    { name: 'Khăn giấy ướt', category: 'shared', quantity: 2, checked: false, assigneeName: '', isSuggested: true },
    { name: 'Loa Bluetooth', category: 'shared', quantity: 1, checked: false, assigneeName: '', isSuggested: true },
  ];

  if (isCold) {
    items.push(
      { name: 'Áo khoác ấm', category: 'specialized', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },
      { name: 'Ô / Áo mưa', category: 'specialized', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true }
    );
  }
  if (isBeach) {
    items.push(
      { name: 'Đồ bơi', category: 'specialized', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },
      { name: 'Kem chống nắng', category: 'specialized', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true }
    );
  }
  if (isOutdoor || (!isCold && !isBeach)) {
    items.push(
      { name: 'Giày thể thao', category: 'specialized', quantity: 1, checked: false, assigneeName: defaultAssignee, isSuggested: true },
      { name: 'Xịt chống muỗi', category: 'specialized', quantity: 1, checked: false, assigneeName: '', isSuggested: true }
    );
  }

  return items.map((item, idx) => ({
    ...item,
    id: `pack-sug-${idx + 1}-${Date.now().toString(36)}`,
  }));
}

export function generateStarterTasks(
  numDays: number,
  departureDateIso: string,
  hostNickname: string
): TripTaskItem[] {
  const baseTasks: Array<Omit<TripTaskItem, 'id'>> = [
    {
      title: 'Chốt phương tiện di chuyển cho cả nhóm',
      assigneeName: hostNickname,
      dueDate: departureDateIso,
      completed: false,
      note: 'Kiểm tra giờ xuất phát hoặc chia xe máy / đặt vé xe.',
    },
    {
      title: 'Liên hệ đặt bàn / kiểm tra giờ mở cửa quán chính',
      assigneeName: '',
      dueDate: departureDateIso,
      completed: false,
      note: 'Tránh hết bàn vào khung giờ cao điểm.',
    },
  ];

  if (numDays >= 2) {
    baseTasks.unshift({
      title: 'Đặt phòng khách sạn / homestay cho cả nhóm',
      assigneeName: hostNickname,
      dueDate: departureDateIso,
      completed: false,
      note: 'Xác nhận giờ check-in và tiền cọc phòng.',
    });
  }

  return baseTasks.map((t, idx) => ({
    ...t,
    id: `task-init-${idx + 1}-${Date.now().toString(36)}`,
  }));
}

export function initializeTripPlannerFromRoom(room: RoomData): TripPlannerData {
  const budgetSummary = calculateBudgetSummary(room);
  const placeSummary = calculatePlaceSummary(room, budgetSummary);

  // Extract departure date from confirmed slot if available, else first room day
  let departureDateIso = room.days[0]?.dateIso || '2026-12-04';
  const primarySlotKey =
    room.confirmedPlan?.selectedSlots?.[0]?.slotKey || room.confirmedPlan?.slotKey;
  if (primarySlotKey) {
    const [slotDate] = primarySlotKey.split('_');
    if (/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      departureDateIso = slotDate;
    }
  }

  const numDays = Math.max(1, Math.min(14, room.days.length || 2));
  const host = room.members.find((m) => m.isHost);

  const confirmedPlaceIds = new Set<string>();
  if (room.confirmedPlan?.selectedPlaces?.length) {
    for (const p of room.confirmedPlan.selectedPlaces.slice(0, 2)) {
      if (p.id) confirmedPlaceIds.add(p.id);
    }
  } else if (room.confirmedPlan?.placeId) {
    confirmedPlaceIds.add(room.confirmedPlan.placeId);
  }

  // Build place pool sorted by likes descending; likes ONLY rank priority (do NOT auto-schedule!)
  const placePool: PlannerPlaceEntry[] = placeSummary.ranked.map((item) => ({
    id: `pool-${item.place.id}`,
    source: 'voted',
    sourcePlaceId: item.place.id,
    name: item.place.name,
    category: item.place.category,
    address: item.place.area,
    priceMin: item.place.priceMin,
    priceMax: item.place.priceMax,
    likesCount: item.likes,
    googleMapsUrl: item.place.googleMapsUrl || buildGoogleMapsSearchUrl(item.place.name, room.area),
    imageUrl: item.place.imageUrl,
    // Pre-mark the 1–2 locked venues as selected (host can toggle freely)
    selectedForTrip: confirmedPlaceIds.has(item.place.id),
  }));

  const inheritedPerPersonBudgetVnd =
    room.features.budget && budgetSummary.submittedCount > 0
      ? budgetSummary.sharedCeilingVnd
      : null;
  const inheritedBudgetLabel =
    room.features.budget && budgetSummary.submittedCount > 0
      ? `${budgetSummary.displayText}/người`
      : null;
  const inheritedGroupTotalVnd =
    room.features.budget && budgetSummary.submittedCount > 0
      ? budgetSummary.groupTotalVnd
      : null;
  const inheritedBudgetSubmittedCount =
    room.features.budget && budgetSummary.submittedCount > 0
      ? budgetSummary.submittedCount
      : null;

  const nowIso = new Date().toISOString();

  return {
    initializedAt: nowIso,
    tripTitle: room.title,
    area: room.area,
    departureDateIso,
    numDays,
    inheritedPerPersonBudgetVnd,
    inheritedBudgetLabel,
    inheritedGroupTotalVnd,
    inheritedBudgetSubmittedCount,
    isFinalized: false,
    placePool,
    itinerary: [],
    packingList: generateSuggestedPackingList(
      room.area,
      numDays,
      room.activities || [room.activity],
      ''
    ),
    expenses: [],
    tasks: generateStarterTasks(numDays, departureDateIso, host?.nickname || ''),
    proposals: [],
    updatedAt: nowIso,
  };
}

export interface MemberExpenseBalance {
  name: string;
  paidVnd: number;
  shareVnd: number;
  netVnd: number; // > 0 means others owe this member; < 0 means this member owes
}

export interface ExpenseSettlementTransfer {
  from: string;
  to: string;
  amountVnd: number;
}

export interface ExpenseSettlementSummary {
  totalTrackedActualVnd: number;
  unassignedActualVnd: number;
  sharePerPersonVnd: number;
  balances: MemberExpenseBalance[];
  transfers: ExpenseSettlementTransfer[];
}

/**
 * Computes equal-split member balances and minimal pairwise transfers ("ai chuyển cho ai")
 * from actual expenses with a recorded payer (`paidBy`).
 */
export function calculateExpenseSettlements(
  expenses: TripExpenseItem[],
  memberNicknames: string[]
): ExpenseSettlementSummary {
  const uniqueNames: string[] = [];
  const seen = new Set<string>();
  for (const raw of memberNicknames) {
    const clean = raw.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    uniqueNames.push(clean);
  }

  let totalTrackedActualVnd = 0;
  let unassignedActualVnd = 0;
  const paidByName = new Map<string, number>();

  for (const exp of expenses) {
    const amount = Math.max(0, Math.round(exp.actualVnd || 0));
    if (amount <= 0) continue;
    const payer = (exp.paidBy || '').trim();
    if (!payer) {
      unassignedActualVnd += amount;
      continue;
    }
    if (!seen.has(payer)) {
      seen.add(payer);
      uniqueNames.push(payer);
    }
    totalTrackedActualVnd += amount;
    paidByName.set(payer, (paidByName.get(payer) ?? 0) + amount);
  }

  const count = Math.max(1, uniqueNames.length);
  const sharePerPersonVnd = Math.round(totalTrackedActualVnd / count);

  const balances: MemberExpenseBalance[] = uniqueNames.map((name) => {
    const paidVnd = paidByName.get(name) ?? 0;
    return {
      name,
      paidVnd,
      shareVnd: sharePerPersonVnd,
      netVnd: paidVnd - sharePerPersonVnd,
    };
  });

  // Greedy minimal-transfer settlement
  const creditors = balances
    .filter((b) => b.netVnd > 500)
    .map((b) => ({ name: b.name, amount: b.netVnd }))
    .sort((a, b) => b.amount - a.amount);

  const debtors = balances
    .filter((b) => b.netVnd < -500)
    .map((b) => ({ name: b.name, amount: Math.abs(b.netVnd) }))
    .sort((a, b) => b.amount - a.amount);

  const transfers: ExpenseSettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transferAmt = Math.min(debtor.amount, creditor.amount);
    if (transferAmt >= 1000) {
      transfers.push({
        from: debtor.name,
        to: creditor.name,
        amountVnd: Math.round(transferAmt / 1000) * 1000,
      });
    }
    debtor.amount -= transferAmt;
    creditor.amount -= transferAmt;
    if (debtor.amount <= 500) i++;
    if (creditor.amount <= 500) j++;
  }

  return {
    totalTrackedActualVnd,
    unassignedActualVnd,
    sharePerPersonVnd,
    balances,
    transfers,
  };
}

export function buildSettlementShareText(
  tripTitle: string,
  settlement: ExpenseSettlementSummary
): string {
  const lines: string[] = [
    `💸 CHIA TIỀN CHUYẾN ĐI: ${tripTitle.toUpperCase()}`,
    `• Tổng đã chi (có người ứng): ${formatVnd(settlement.totalTrackedActualVnd)}`,
    `• Chia đều mỗi người: ${formatVnd(settlement.sharePerPersonVnd)}`,
  ];

  if (settlement.transfers.length > 0) {
    lines.push('', '🔁 Chuyển khoản bù trừ:');
    for (const t of settlement.transfers) {
      lines.push(`• ${t.from} → ${t.to}: ${formatVnd(t.amountVnd)}`);
    }
  } else {
    lines.push('', '✅ Mọi người đã cân bằng chi phí.');
  }

  if (settlement.unassignedActualVnd > 0) {
    lines.push(
      '',
      `⚠️ Lưu ý: còn ${formatVnd(settlement.unassignedActualVnd)} thực chi chưa ghi Người ứng.`
    );
  }
  return lines.join('\n');
}

export function buildTripPlannerShareSummary(room: RoomData, planner: TripPlannerData): string {
  const days = buildPlannerDays(planner.departureDateIso, planner.numDays);
  const lines: string[] = [];

  lines.push(`CHỐT KÈO · LỊCH TRÌNH CHUYẾN ĐI: ${planner.tripTitle}`);
  lines.push(`Khu vực: ${planner.area} · ${formatTripDurationLabel(planner.numDays)}`);
  lines.push(`Thành viên (${room.members.length}): ${room.members.map((m) => m.nickname).join(', ')}`);
  if (planner.inheritedBudgetLabel) {
    lines.push(`Ngân sách nhóm tham khảo: ${planner.inheritedBudgetLabel}`);
  }
  lines.push('');

  for (let dayIdx = 0; dayIdx < days.length; dayIdx++) {
    const day = days[dayIdx];
    const dayItems = planner.itinerary
      .filter((it) => it.dayIndex === dayIdx)
      .sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));

    lines.push(`Ngày ${day.dayNumber} (${day.fullLabel}):`);
    if (dayItems.length === 0) {
      lines.push('  - Chưa xếp hoạt động');
    } else {
      for (const it of dayItems) {
        const who = it.assigneeName ? ` [Phụ trách: ${it.assigneeName}]` : '';
        lines.push(`  • ${it.startTime}–${it.endTime}: ${it.title}${it.address ? ` (${it.address})` : ''}${who}`);
      }
    }
  }

  const totalEst = planner.expenses.reduce((s, e) => s + (e.estimatedVnd || 0), 0);
  const totalAct = planner.expenses.reduce((s, e) => s + (e.actualVnd || 0), 0);
  if (totalEst > 0 || totalAct > 0) {
    lines.push('');
    lines.push(
      `Chi phí dự kiến: ${formatVnd(totalEst)} (~${formatVnd(totalEst / Math.max(1, room.members.length))}/người)`
    );
    if (totalAct > 0) {
      lines.push(`Chi phí thực tế đã ghi: ${formatVnd(totalAct)}`);
    }
  }

  const missingPack = planner.packingList.filter((p) => !p.checked);
  if (planner.packingList.length > 0) {
    lines.push('');
    lines.push(
      `Hành trang: ${planner.packingList.length - missingPack.length}/${planner.packingList.length} đã chuẩn bị`
    );
    if (missingPack.length > 0) {
      lines.push(
        `Còn thiếu: ${missingPack
          .slice(0, 6)
          .map((p) => p.name)
          .join(', ')}${missingPack.length > 6 ? '...' : ''}`
      );
    }
  }

  return lines.join('\n');
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports a clean, Vietnamese-diacritic-perfect A4 PDF via hidden print iframe
 * (never uses window.open or window.alert).
 */
export function exportTripPlannerToPdf(room: RoomData, planner: TripPlannerData): boolean {
  if (typeof document === 'undefined') return false;

  const days = buildPlannerDays(planner.departureDateIso, planner.numDays);
  const totalEst = planner.expenses.reduce((s, e) => s + (e.estimatedVnd || 0), 0);
  const totalAct = planner.expenses.reduce((s, e) => s + (e.actualVnd || 0), 0);
  const memberCount = Math.max(1, room.members.length);

  const daysHtml = days
    .map((day, idx) => {
      const items = planner.itinerary
        .filter((it) => it.dayIndex === idx)
        .sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));

      const rows =
        items.length === 0
          ? `<p class="muted">Chưa có hoạt động trong ngày này.</p>`
          : `<table>
              <thead>
                <tr>
                  <th style="width:110px;">Thời gian</th>
                  <th>Hoạt động & địa điểm</th>
                  <th style="width:140px;">Phụ trách</th>
                </tr>
              </thead>
              <tbody>
                ${items
                  .map(
                    (it) => `
                  <tr>
                    <td class="mono">${escapeHtml(it.startTime)} – ${escapeHtml(it.endTime)}</td>
                    <td>
                      <strong>${escapeHtml(it.title)}</strong>
                      ${it.address ? `<div class="sub">${escapeHtml(it.address)}</div>` : ''}
                      ${it.note ? `<div class="note">Ghi chú: ${escapeHtml(it.note)}</div>` : ''}
                    </td>
                    <td>${escapeHtml(it.assigneeName || 'Cả nhóm')}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>`;

      return `
        <section class="day-block">
          <h3>Ngày ${day.dayNumber} — ${escapeHtml(day.fullLabel)}</h3>
          ${rows}
        </section>`;
    })
    .join('');

  const packingHtml = PACKING_CATEGORIES.map((cat) => {
    const list = planner.packingList.filter((p) => p.category === cat.id);
    if (list.length === 0) return '';
    return `
      <div class="pack-group">
        <h4>${escapeHtml(cat.label)}</h4>
        <ul>
          ${list
            .map(
              (item) => `
            <li>
              <span class="checkbox">${item.checked ? '☑' : '☐'}</span>
              <span>${escapeHtml(item.name)} (x${item.quantity})</span>
              ${item.assigneeName ? `<span class="sub"> — ${escapeHtml(item.assigneeName)}</span>` : ''}
            </li>`
            )
            .join('')}
        </ul>
      </div>`;
  }).join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Chốt Kèo — ${escapeHtml(planner.tripTitle)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; line-height: 1.45; font-size: 12px; margin: 0; }
    header { border-bottom: 2px solid #15803d; padding-bottom: 12px; margin-bottom: 16px; display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
    .brand { color: #15803d; font-weight: 800; font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; }
    .logo-img { height: 40px; width: auto; object-fit: contain; }
    h1 { font-size: 22px; margin: 4px 0 6px; color: #0f172a; }
    .meta { color: #475569; font-size: 12px; }
    h2 { font-size: 15px; margin: 18px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #e2e8f0; color: #0f172a; }
    h3 { font-size: 13px; margin: 12px 0 6px; color: #15803d; }
    h4 { font-size: 12px; margin: 8px 0 4px; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 700; font-size: 11px; color: #475569; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .sub { color: #64748b; font-size: 11px; margin-top: 2px; }
    .note { color: #334155; font-size: 11px; font-style: italic; margin-top: 2px; }
    .muted { color: #64748b; font-style: italic; margin: 4px 0 10px; }
    .day-block { page-break-inside: avoid; margin-bottom: 10px; }
    .pack-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .pack-group { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; page-break-inside: avoid; }
    ul { list-style: none; padding: 0; margin: 4px 0 0; }
    li { margin-bottom: 4px; }
    .checkbox { font-size: 13px; margin-right: 4px; }
    .budget-bar { display: flex; gap: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; }
    .budget-cell { flex: 1; }
    .budget-label { font-size: 10px; color: #64748b; }
    .budget-val { font-size: 14px; font-weight: 800; margin-top: 2px; }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="brand">Trip Planner</div>
      <h1>${escapeHtml(planner.tripTitle)}</h1>
      <div class="meta">
        Khu vực: <strong>${escapeHtml(planner.area)}</strong> ·
        Thời lượng: <strong>${escapeHtml(formatTripDurationLabel(planner.numDays))}</strong> ·
        Khởi hành: <strong class="mono">${escapeHtml(days[0]?.fullLabel || planner.departureDateIso)}</strong> ·
        Mã phòng: <strong class="mono">${escapeHtml(room.code)}</strong>
      </div>
      <div class="meta" style="margin-top: 4px;">
        Thành viên (${room.members.length}): ${escapeHtml(room.members.map((m) => m.nickname).join(', '))}
      </div>
    </div>
    <img class="logo-img" src="${escapeHtml(window.location.origin)}/assets/aistudio/Logo_Ch_t_K_o_xanh_v_ng_vui_nh_n_79c43f92.webp" alt="Chốt Kèo" />
  </header>

  <h2>1. Lịch trình chi tiết theo ngày</h2>
  ${daysHtml}

  ${
    totalEst > 0 || totalAct > 0 || planner.inheritedBudgetLabel
      ? `
    <h2>2. Tổng quan chi phí chuyến đi</h2>
    <div class="budget-bar">
      ${
        planner.inheritedBudgetLabel
          ? `<div class="budget-cell"><div class="budget-label">Ngân sách nhóm tham khảo</div><div class="budget-val mono">${escapeHtml(planner.inheritedBudgetLabel)}</div></div>`
          : ''
      }
      <div class="budget-cell"><div class="budget-label">Tổng dự kiến</div><div class="budget-val mono">${escapeHtml(formatVnd(totalEst))}</div><div class="sub mono">~${escapeHtml(formatVnd(totalEst / memberCount))}/người</div></div>
      <div class="budget-cell"><div class="budget-label">Tổng thực tế</div><div class="budget-val mono">${escapeHtml(formatVnd(totalAct))}</div><div class="sub mono">~${escapeHtml(formatVnd(totalAct / memberCount))}/người</div></div>
    </div>`
      : ''
  }

  <h2>${totalEst > 0 || totalAct > 0 || planner.inheritedBudgetLabel ? '3' : '2'}. Hành trang cần chuẩn bị</h2>
  <div class="pack-grid">
    ${packingHtml || '<p class="muted">Chưa có vật dụng trong danh sách.</p>'}
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }
  }, 250);

  return true;
}
