import { getSupabaseClient, requireSupabaseClient } from '../lib/supabase';

export type FeedbackExperienceMode = 'group_host' | 'group_member' | 'solo' | 'browsing';
export type FeedbackDeviceContext = 'mobile_inapp' | 'mobile_browser' | 'desktop';
export type FeedbackCompletedFlow = 'yes_smooth' | 'yes_friction' | 'no_dropped';
export type FeedbackFrictionPoint =
  | 'auth'
  | 'create_room'
  | 'heatmap'
  | 'budget'
  | 'swipe'
  | 'chat'
  | 'trip_planner'
  | 'none';
export type FeedbackWouldReuse = 'definitely' | 'maybe' | 'unlikely';

export interface BetaFeedbackSubmission {
  experience_mode: FeedbackExperienceMode;
  device_context: FeedbackDeviceContext;
  completed_flow: FeedbackCompletedFlow;
  friction_points: FeedbackFrictionPoint[];
  rating: number;
  would_reuse: FeedbackWouldReuse;
  suggestion: string;
  contact_info: string;
  page_context: string;
  room_code: string | null;
  user_uid: string | null;
  user_agent_summary: string;
}

export interface BetaFeedbackRow extends BetaFeedbackSubmission {
  id: string;
  created_at: string;
}

export const EXPERIENCE_MODE_OPTIONS: ReadonlyArray<{
  value: FeedbackExperienceMode;
  label: string;
  shortLabel: string;
}> = [
  { value: 'group_host', label: 'Tạo phòng đi nhóm (Chủ phòng)', shortLabel: 'Chủ phòng' },
  { value: 'group_member', label: 'Vào phòng qua link / mã mời (Thành viên)', shortLabel: 'Thành viên' },
  { value: 'solo', label: 'Chế độ Đi một mình (Solo)', shortLabel: 'Đi một mình' },
  { value: 'browsing', label: 'Mới lướt xem thử trang chủ', shortLabel: 'Xem thử' },
];

export const DEVICE_CONTEXT_OPTIONS: ReadonlyArray<{
  value: FeedbackDeviceContext;
  label: string;
  shortLabel: string;
}> = [
  {
    value: 'mobile_inapp',
    label: 'Điện thoại — mở trong Zalo / Messenger',
    shortLabel: 'Zalo / Messenger',
  },
  {
    value: 'mobile_browser',
    label: 'Điện thoại — trình duyệt Safari / Chrome',
    shortLabel: 'Mobile Web',
  },
  { value: 'desktop', label: 'Máy tính (Laptop / PC)', shortLabel: 'Máy tính' },
];

export const COMPLETED_FLOW_OPTIONS: ReadonlyArray<{
  value: FeedbackCompletedFlow;
  label: string;
  shortLabel: string;
}> = [
  { value: 'yes_smooth', label: 'Có, chốt nhanh & dễ hiểu', shortLabel: 'Chốt nhanh' },
  { value: 'yes_friction', label: 'Có, nhưng hơi khựng ở vài chỗ', shortLabel: 'Chốt được (hơi khựng)' },
  { value: 'no_dropped', label: 'Chưa xong (bị lỗi hoặc thấy rối)', shortLabel: 'Chưa xong / Thoát' },
];

export const FRICTION_POINT_OPTIONS: ReadonlyArray<{
  value: FeedbackFrictionPoint;
  label: string;
}> = [
  { value: 'auth', label: 'Đăng nhập (Google / Email)' },
  { value: 'create_room', label: 'Tạo phòng (khu vực, ngày, tính năng)' },
  { value: 'heatmap', label: 'Chấm giờ rảnh (Heatmap)' },
  { value: 'budget', label: 'Nhập Ngân sách của bạn' },
  { value: 'swipe', label: 'Quẹt địa điểm / Video review' },
  { value: 'chat', label: 'Chat nhóm trong phòng' },
  { value: 'trip_planner', label: 'Trip Planner (Lịch trình / Chi phí / Chuẩn bị)' },
  { value: 'none', label: 'Không chỗ nào bất tiện, mọi thứ đều ổn' },
];

export const WOULD_REUSE_OPTIONS: ReadonlyArray<{
  value: FeedbackWouldReuse;
  label: string;
  shortLabel: string;
}> = [
  { value: 'definitely', label: 'Chắc chắn có', shortLabel: 'Chắc chắn có' },
  { value: 'maybe', label: 'Có thể, nếu cải thiện vài điểm nhỏ', shortLabel: 'Có thể' },
  { value: 'unlikely', label: 'Chưa chắc, vẫn quen nhắn Zalo/Messenger hơn', shortLabel: 'Chưa chắc' },
];

export function detectDeviceContext(): FeedbackDeviceContext {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/FBAN|FBAV|Instagram|Zalo|Line\/|TikTok|BytedanceWebview|wv\)/i.test(ua)) {
    return 'mobile_inapp';
  }
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) {
    return 'mobile_browser';
  }
  return 'desktop';
}

export function buildUserAgentSummary(): string {
  if (typeof navigator === 'undefined') return 'unknown';
  const ua = navigator.userAgent || '';
  const platform =
    /iPhone/i.test(ua)
      ? 'iPhone'
      : /iPad/i.test(ua)
        ? 'iPad'
        : /Android/i.test(ua)
          ? 'Android'
          : /Windows/i.test(ua)
            ? 'Windows'
            : /Mac OS X/i.test(ua)
              ? 'macOS'
              : 'Other';
  const app = /Zalo/i.test(ua)
    ? 'Zalo'
    : /FBAN|FBAV/i.test(ua)
      ? 'Messenger/FB'
      : /Instagram/i.test(ua)
        ? 'Instagram'
        : /Edg\//i.test(ua)
          ? 'Edge'
          : /Chrome\//i.test(ua)
            ? 'Chrome'
            : /Safari\//i.test(ua)
              ? 'Safari'
              : /Firefox\//i.test(ua)
                ? 'Firefox'
                : 'Browser';
  const viewport =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '';
  return [platform, app, viewport].filter(Boolean).join(' · ').slice(0, 160);
}

export async function submitBetaFeedback(
  input: Omit<BetaFeedbackSubmission, 'user_agent_summary'>
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Hệ thống khảo sát chưa được kết nối Supabase.');
  }

  const payload: BetaFeedbackSubmission = {
    ...input,
    suggestion: input.suggestion.trim().slice(0, 1000),
    contact_info: input.contact_info.trim().slice(0, 160),
    page_context: input.page_context.trim().slice(0, 80) || 'home',
    room_code: input.room_code ? input.room_code.trim().slice(0, 32) : null,
    user_uid: input.user_uid ? input.user_uid.trim().slice(0, 128) : null,
    user_agent_summary: buildUserAgentSummary(),
  };

  const { error } = await supabase.from('beta_feedback').insert(payload);
  if (error) {
    if (error.code === '42P01' || error.message.includes('beta_feedback')) {
      throw new Error(
        'Bảng beta_feedback chưa được tạo trên Supabase. Hãy chạy file supabase/migrations/002_beta_feedback.sql.'
      );
    }
    throw new Error(error.message || 'Không thể gửi góp ý lúc này. Vui lòng thử lại.');
  }
}

export async function fetchBetaFeedbackList(): Promise<BetaFeedbackRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('beta_feedback')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    if (error.code === '42P01' || error.message.includes('beta_feedback')) {
      throw new Error(
        'Bảng beta_feedback chưa tồn tại trên Supabase. Hãy mở SQL Editor và chạy file supabase/migrations/002_beta_feedback.sql.'
      );
    }
    throw new Error(error.message || 'Không thể tải danh sách khảo sát.');
  }
  return (data ?? []) as BetaFeedbackRow[];
}

export async function deleteBetaFeedback(id: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('beta_feedback').delete().eq('id', id);
  if (error) {
    throw new Error(error.message || 'Không thể xóa phản hồi này.');
  }
}

const labelFrom = <T extends string>(
  list: ReadonlyArray<{ value: T; label: string }>,
  val: T
): string => list.find((o) => o.value === val)?.label ?? val;

export function exportFeedbackToCsv(rows: BetaFeedbackRow[]): void {
  const headers = [
    'Thời gian',
    'Chế độ trải nghiệm',
    'Thiết bị / Trình duyệt',
    'Hoàn thành chốt kèo',
    'Điểm khó khăn',
    'Điểm sao (1-5)',
    'Ý định dùng lại',
    'Góp ý chi tiết',
    'Liên hệ',
    'Màn hình gửi',
    'Mã phòng',
    'Thông số thiết bị',
  ];

  const escapeCsv = (value: string | number | null | undefined) => {
    const str = String(value ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) =>
      [
        new Date(r.created_at).toLocaleString('vi-VN'),
        labelFrom(EXPERIENCE_MODE_OPTIONS, r.experience_mode),
        labelFrom(DEVICE_CONTEXT_OPTIONS, r.device_context),
        labelFrom(COMPLETED_FLOW_OPTIONS, r.completed_flow),
        (r.friction_points ?? [])
          .map((fp) => labelFrom(FRICTION_POINT_OPTIONS, fp))
          .join('; '),
        r.rating,
        labelFrom(WOULD_REUSE_OPTIONS, r.would_reuse),
        r.suggestion,
        r.contact_info,
        r.page_context,
        r.room_code ?? '',
        r.user_agent_summary,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  // UTF-8 BOM ensures Vietnamese characters render cleanly in Microsoft Excel
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chot-keo-khao-sat-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
