import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  ImageDown,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Repeat,
  Search,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import {
  BetaFeedbackRow,
  COMPLETED_FLOW_OPTIONS,
  deleteBetaFeedback,
  DEVICE_CONTEXT_OPTIONS,
  EXPERIENCE_MODE_OPTIONS,
  exportFeedbackToCsv,
  FeedbackDeviceContext,
  FeedbackExperienceMode,
  fetchBetaFeedbackList,
  FRICTION_POINT_OPTIONS,
  WOULD_REUSE_OPTIONS,
} from '../../services/feedbackService';
import {
  exportDailyTrendChartPng,
  exportDonutChartPng,
  exportFullFeedbackReportPng,
  exportHorizontalBarChartPng,
  exportKpiSummaryPng,
} from '../../utils/feedbackChartExport';

interface DonutSegment {
  label: string;
  count: number;
  pct: number;
  color: string;
  dotClass: string;
}

function SvgDonutChart({
  segments,
  centerValue,
  centerCaption,
}: {
  segments: DonutSegment[];
  centerValue: string;
  centerCaption: string;
}) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth="16"
          />
          {segments.map((seg) => {
            if (seg.pct <= 0) return null;
            const dashLength = (seg.pct / 100) * circumference;
            const dashOffset = -(cumulativePct / 100) * circumference;
            cumulativePct += seg.pct;
            return (
              <circle
                key={seg.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="16"
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xl font-extrabold font-mono text-slate-900 tabular-nums leading-none">
            {centerValue}
          </span>
          <span className="text-[11px] font-medium text-slate-500 mt-1">{centerCaption}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 min-w-0 text-slate-700 font-medium">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${seg.dotClass}`} />
              <span className="truncate">{seg.label}</span>
            </span>
            <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
              {seg.count}{' '}
              <span className="font-normal text-slate-400">({seg.pct.toFixed(0)}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SaveChartButton({
  saved,
  busy,
  onClick,
  label = 'Lưu ảnh',
}: {
  saved: boolean;
  busy: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      title="Tải ảnh PNG độ nét cao của mục này"
      className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
        saved
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-white border-slate-200 text-slate-600 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700'
      }`}
    >
      {busy ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : saved ? (
        <Check className="w-3.5 h-3.5" />
      ) : (
        <ImageDown className="w-3.5 h-3.5" />
      )}
      <span>{saved ? 'Đã lưu' : label}</span>
    </button>
  );
}

function HorizontalBarGroup({
  title,
  subtitle,
  action,
  items,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  items: Array<{ label: string; count: number; pct: number; barClass: string }>;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-slate-900">{title}</h4>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="space-y-2.5">
        {items.map((item) => (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 truncate">{item.label}</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                {item.count}{' '}
                <span className="font-normal text-slate-400">({item.pct.toFixed(0)}%)</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${item.barClass}`}
                style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.pct)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminFeedbackPage() {
  const { role } = useAdminAuth();
  const canDelete = role === 'super_admin' || role === 'editor';

  const [rows, setRows] = useState<BetaFeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  // Filters
  const [modeFilter, setModeFilter] = useState<'all' | FeedbackExperienceMode>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | FeedbackDeviceContext>('all');
  const [ratingFilter, setRatingFilter] = useState<'all' | 'low' | 'mid' | 'high'>('all');
  const [searchText, setSearchText] = useState('');

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchBetaFeedbackList();
      setRows(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu khảo sát.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((r) => {
      if (modeFilter !== 'all' && r.experience_mode !== modeFilter) return false;
      if (deviceFilter !== 'all' && r.device_context !== deviceFilter) return false;
      if (ratingFilter === 'low' && r.rating > 2) return false;
      if (ratingFilter === 'mid' && r.rating !== 3) return false;
      if (ratingFilter === 'high' && r.rating < 4) return false;
      if (q) {
        const hay = `${r.suggestion} ${r.contact_info} ${r.room_code ?? ''} ${r.user_agent_summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, modeFilter, deviceFilter, ratingFilter, searchText]);

  const analytics = useMemo(() => {
    const total = filteredRows.length;
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const last7DaysCount = filteredRows.filter(
      (r) => new Date(r.created_at).getTime() >= sevenDaysAgo
    ).length;

    const avgRating =
      total > 0 ? filteredRows.reduce((sum, r) => sum + (r.rating || 0), 0) / total : 0;
    const positiveCount = filteredRows.filter((r) => r.rating >= 4).length;

    const completedSmooth = filteredRows.filter((r) => r.completed_flow === 'yes_smooth').length;
    const completedFriction = filteredRows.filter((r) => r.completed_flow === 'yes_friction').length;
    const droppedCount = filteredRows.filter((r) => r.completed_flow === 'no_dropped').length;
    const completionPct =
      total > 0 ? ((completedSmooth + completedFriction) / total) * 100 : 0;

    const reuseDefinitely = filteredRows.filter((r) => r.would_reuse === 'definitely').length;
    const reuseMaybe = filteredRows.filter((r) => r.would_reuse === 'maybe').length;
    const reuseUnlikely = filteredRows.filter((r) => r.would_reuse === 'unlikely').length;
    const reusePositivePct = total > 0 ? ((reuseDefinitely + reuseMaybe) / total) * 100 : 0;

    const ratingDist = [5, 4, 3, 2, 1].map((star) => {
      const count = filteredRows.filter((r) => r.rating === star).length;
      return {
        star,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
      };
    });

    const reuseSegments: DonutSegment[] = [
      {
        label: 'Chắc chắn dùng lại',
        count: reuseDefinitely,
        pct: total > 0 ? (reuseDefinitely / total) * 100 : 0,
        color: '#059669',
        dotClass: 'bg-emerald-600',
      },
      {
        label: 'Có thể (nếu sửa thêm)',
        count: reuseMaybe,
        pct: total > 0 ? (reuseMaybe / total) * 100 : 0,
        color: '#f59e0b',
        dotClass: 'bg-amber-500',
      },
      {
        label: 'Chưa chắc / Quen Zalo',
        count: reuseUnlikely,
        pct: total > 0 ? (reuseUnlikely / total) * 100 : 0,
        color: '#e11d48',
        dotClass: 'bg-rose-600',
      },
    ];

    const deviceSegments: DonutSegment[] = [
      {
        label: 'Zalo / Messenger (In-App)',
        count: filteredRows.filter((r) => r.device_context === 'mobile_inapp').length,
        pct:
          total > 0
            ? (filteredRows.filter((r) => r.device_context === 'mobile_inapp').length / total) * 100
            : 0,
        color: '#ea580c',
        dotClass: 'bg-orange-600',
      },
      {
        label: 'Mobile Safari / Chrome',
        count: filteredRows.filter((r) => r.device_context === 'mobile_browser').length,
        pct:
          total > 0
            ? (filteredRows.filter((r) => r.device_context === 'mobile_browser').length / total) *
              100
            : 0,
        color: '#0284c7',
        dotClass: 'bg-sky-600',
      },
      {
        label: 'Máy tính (Laptop / PC)',
        count: filteredRows.filter((r) => r.device_context === 'desktop').length,
        pct:
          total > 0
            ? (filteredRows.filter((r) => r.device_context === 'desktop').length / total) * 100
            : 0,
        color: '#475569',
        dotClass: 'bg-slate-600',
      },
    ];

    const frictionRanked = FRICTION_POINT_OPTIONS.map((opt) => {
      const count = filteredRows.filter((r) => (r.friction_points ?? []).includes(opt.value)).length;
      return {
        value: opt.value,
        label: opt.label,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
      };
    }).sort((a, b) => {
      if (a.value === 'none') return 1;
      if (b.value === 'none') return -1;
      return b.count - a.count;
    });

    const modeBreakdown = EXPERIENCE_MODE_OPTIONS.map((opt, idx) => {
      const count = filteredRows.filter((r) => r.experience_mode === opt.value).length;
      const colors = ['bg-orange-600', 'bg-sky-600', 'bg-emerald-600', 'bg-slate-400'];
      return {
        label: opt.label,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
        barClass: colors[idx % colors.length],
      };
    });

    const completionBreakdown = [
      {
        label: 'Chốt nhanh & dễ hiểu',
        count: completedSmooth,
        pct: total > 0 ? (completedSmooth / total) * 100 : 0,
        barClass: 'bg-emerald-600',
      },
      {
        label: 'Chốt được nhưng hơi khựng',
        count: completedFriction,
        pct: total > 0 ? (completedFriction / total) * 100 : 0,
        barClass: 'bg-amber-500',
      },
      {
        label: 'Chưa xong (bị lỗi / rối)',
        count: droppedCount,
        pct: total > 0 ? (droppedCount / total) * 100 : 0,
        barClass: 'bg-rose-600',
      },
    ];

    // 14-day daily trend chart
    const dailyBuckets: Array<{ key: string; label: string; count: number }> = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const dt = new Date(now);
      dt.setDate(now.getDate() - i);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      dailyBuckets.push({
        key: `${y}-${m}-${d}`,
        label: `${d}/${m}`,
        count: 0,
      });
    }
    const bucketMap = new Map(dailyBuckets.map((b) => [b.key, b]));
    for (const r of filteredRows) {
      const dt = new Date(r.created_at);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      const bucket = bucketMap.get(key);
      if (bucket) bucket.count += 1;
    }
    const maxDailyCount = Math.max(1, ...dailyBuckets.map((b) => b.count));

    const openSuggestions = filteredRows.filter((r) => r.suggestion.trim().length > 0);

    return {
      total,
      last7DaysCount,
      avgRating,
      positivePct: total > 0 ? (positiveCount / total) * 100 : 0,
      completionPct,
      completedSmooth,
      reusePositivePct,
      reuseDefinitely,
      ratingDist,
      reuseSegments,
      deviceSegments,
      frictionRanked,
      modeBreakdown,
      completionBreakdown,
      dailyBuckets,
      maxDailyCount,
      openSuggestions,
    };
  }, [filteredRows]);

  const handleDelete = async (id: string) => {
    if (!canDelete) return;
    if (!window.confirm('Xóa phiếu khảo sát này khỏi hệ thống?')) return;
    setDeletingId(id);
    try {
      await deleteBetaFeedback(id);
      setRows((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa phản hồi.');
    } finally {
      setDeletingId(null);
    }
  };

  const getShortLabel = <T extends string>(
    list: ReadonlyArray<{ value: T; shortLabel?: string; label: string }>,
    val: T
  ) => {
    const found = list.find((item) => item.value === val);
    return found?.shortLabel || found?.label || val;
  };

  const hasFilters =
    modeFilter !== 'all' ||
    deviceFilter !== 'all' ||
    ratingFilter !== 'all' ||
    searchText.trim().length > 0;

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (modeFilter !== 'all') parts.push(getShortLabel(EXPERIENCE_MODE_OPTIONS, modeFilter));
    if (deviceFilter !== 'all') parts.push(getShortLabel(DEVICE_CONTEXT_OPTIONS, deviceFilter));
    if (ratingFilter === 'low') parts.push('1-2 sao');
    if (ratingFilter === 'mid') parts.push('3 sao');
    if (ratingFilter === 'high') parts.push('4-5 sao');
    if (searchText.trim()) parts.push(`"${searchText.trim()}"`);
    return parts.length > 0 ? parts.join(' · ') : undefined;
  }, [modeFilter, deviceFilter, ratingFilter, searchText]);

  const runPngExport = async (key: string, fn: () => Promise<void>) => {
    setExportingKey(key);
    try {
      await fn();
      setSavedKey(key);
      window.setTimeout(() => {
        setSavedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xuất ảnh PNG.');
    } finally {
      setExportingKey(null);
    }
  };

  const buildExportData = () => {
    const kpis = [
      {
        label: 'Tổng phiếu khảo sát',
        value: String(analytics.total),
        subtext: `+${analytics.last7DaysCount} phiếu trong 7 ngày qua`,
        accentColor: '#475569',
      },
      {
        label: 'Điểm hài lòng TB',
        value: analytics.total > 0 ? `${analytics.avgRating.toFixed(1)} / 5` : '—',
        subtext: `${analytics.positivePct.toFixed(0)}% đánh giá 4–5 sao`,
        accentColor: '#f59e0b',
      },
      {
        label: 'Hoàn thành chốt kèo',
        value: analytics.total > 0 ? `${analytics.completionPct.toFixed(0)}%` : '—',
        subtext: `${analytics.completedSmooth} phiếu chốt nhanh mượt`,
        accentColor: '#059669',
      },
      {
        label: 'Sẵn sàng dùng lại',
        value: analytics.total > 0 ? `${analytics.reusePositivePct.toFixed(0)}%` : '—',
        subtext: `${analytics.reuseDefinitely} phiếu chọn “Chắc chắn có”`,
        accentColor: '#ea580c',
      },
    ];

    const ratingItems = analytics.ratingDist.map((item) => ({
      label: `${item.star} sao`,
      count: item.count,
      pct: item.pct,
      color: item.star >= 4 ? '#10b981' : item.star === 3 ? '#f59e0b' : '#f43f5e',
    }));

    const frictionItems = analytics.frictionRanked.map((item, idx) => {
      const isNone = item.value === 'none';
      const isTop = !isNone && idx === 0 && item.count > 0;
      return {
        label: item.label,
        count: item.count,
        pct: item.pct,
        color: isNone ? '#10b981' : isTop ? '#e11d48' : '#f97316',
        badge: isTop ? 'Ưu tiên #1' : undefined,
      };
    });

    const modeColors = ['#ea580c', '#0284c7', '#059669', '#94a3b8'];
    const modeItems = analytics.modeBreakdown.map((item, idx) => ({
      label: item.label,
      count: item.count,
      pct: item.pct,
      color: modeColors[idx % modeColors.length],
    }));

    const completionColors = ['#059669', '#f59e0b', '#e11d48'];
    const completionItems = analytics.completionBreakdown.map((item, idx) => ({
      label: item.label,
      count: item.count,
      pct: item.pct,
      color: completionColors[idx % completionColors.length],
    }));

    return {
      kpis,
      ratingItems,
      frictionItems,
      modeItems,
      completionItems,
      reuseDonut: {
        centerValue: `${analytics.reusePositivePct.toFixed(0)}%`,
        centerCaption: 'Muốn dùng lại',
        items: analytics.reuseSegments.map(({ label, count, pct, color }) => ({
          label,
          count,
          pct,
          color,
        })),
      },
      deviceDonut: {
        centerValue: `${(
          analytics.deviceSegments[0].pct + analytics.deviceSegments[1].pct
        ).toFixed(0)}%`,
        centerCaption: 'Dùng điện thoại',
        items: analytics.deviceSegments.map(({ label, count, pct, color }) => ({
          label,
          count,
          pct,
          color,
        })),
      },
    };
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Filters + Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value as typeof modeFilter)}
              aria-label="Lọc theo chế độ trải nghiệm"
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800"
            >
              <option value="all">Tất cả chế độ</option>
              {EXPERIENCE_MODE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.shortLabel}
                </option>
              ))}
            </select>

            <select
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value as typeof deviceFilter)}
              aria-label="Lọc theo thiết bị"
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800"
            >
              <option value="all">Tất cả thiết bị</option>
              {DEVICE_CONTEXT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.shortLabel}
                </option>
              ))}
            </select>

            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value as typeof ratingFilter)}
              aria-label="Lọc theo số sao"
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800"
            >
              <option value="all">Tất cả điểm sao</option>
              <option value="low">1–2★ (Cần ưu tiên sửa)</option>
              <option value="mid">3★ (Trung bình)</option>
              <option value="high">4–5★ (Hài lòng)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadFeedback()}
              disabled={loading}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0 || exportingKey === 'full'}
              onClick={() => {
                const data = buildExportData();
                void runPngExport('full', () =>
                  exportFullFeedbackReportPng({
                    totalResponses: analytics.total,
                    filterSummary,
                    ...data,
                  })
                );
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 disabled:opacity-40 text-orange-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              {exportingKey === 'full' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : savedKey === 'full' ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <ImageDown className="w-4 h-4" />
              )}
              <span>{savedKey === 'full' ? 'Đã lưu báo cáo' : 'Tải ảnh tổng hợp'}</span>
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={() => exportFeedbackToCsv(filteredRows)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Xuất CSV ({filteredRows.length})</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm trong góp ý, mã phòng, email/Zalo, thiết bị..."
              className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
            />
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setModeFilter('all');
                setDeviceFilter('all');
                setRatingFilter('all');
                setSearchText('');
              }}
              className="text-xs font-semibold text-orange-700 hover:text-orange-800 px-2 py-1 self-start sm:self-auto"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-sm text-amber-950"
        >
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">Chưa đọc được bảng khảo sát trên Supabase</p>
            <p className="text-xs text-amber-900 leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 text-orange-600 animate-spin" />
          <p className="text-sm font-medium">Đang tổng hợp dữ liệu khảo sát...</p>
        </div>
      ) : (
        <>
          {/* 4 KPI Summary Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Chỉ số tổng quan
              </p>
              {analytics.total > 0 && (
                <SaveChartButton
                  busy={exportingKey === 'kpi'}
                  saved={savedKey === 'kpi'}
                  onClick={() => {
                    const data = buildExportData();
                    void runPngExport('kpi', () =>
                      exportKpiSummaryPng({
                        kpis: data.kpis,
                        totalResponses: analytics.total,
                        filterSummary,
                      })
                    );
                  }}
                />
              )}
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Tổng phiếu</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
                {analytics.total}
              </p>
              <p className="text-xs text-slate-500">
                +{analytics.last7DaysCount} phiếu trong 7 ngày qua
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Điểm hài lòng TB</span>
                <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
                {analytics.total > 0 ? analytics.avgRating.toFixed(1) : '—'}
                <span className="text-sm font-semibold text-slate-400"> / 5</span>
              </p>
              <p className="text-xs text-emerald-700 font-medium">
                {analytics.positivePct.toFixed(0)}% đánh giá 4–5 sao
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Hoàn thành chốt kèo</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
                {analytics.total > 0 ? `${analytics.completionPct.toFixed(0)}%` : '—'}
              </p>
              <p className="text-xs text-slate-500">
                {analytics.completedSmooth} phiếu chốt nhanh mượt
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Sẵn sàng dùng lại</span>
                <Repeat className="w-4 h-4 text-orange-600" />
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 tabular-nums">
                {analytics.total > 0 ? `${analytics.reusePositivePct.toFixed(0)}%` : '—'}
              </p>
              <p className="text-xs text-slate-500">
                {analytics.reuseDefinitely} phiếu chọn “Chắc chắn có”
              </p>
            </div>
          </div>
          </div>

          {analytics.total === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
              <MessageSquareText className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                {hasFilters
                  ? 'Không có phiếu khảo sát nào khớp bộ lọc hiện tại'
                  : 'Chưa có phản hồi nào từ người dùng'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Khi người dùng bấm nút “Góp ý” trên trang Chốt Kèo và gửi biểu mẫu, toàn bộ biểu đồ
                và bảng phân tích sẽ tự động hiển thị tại đây.
              </p>
            </div>
          ) : (
            <>
              {/* Row 1: Rating Histogram + Reuse Intent Donut */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Câu 4 · Phân bố điểm hài lòng (1–5 sao)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Nhìn nhanh tỷ lệ trải nghiệm tích cực và các phiếu điểm thấp cần xử lý.
                      </p>
                    </div>
                    <SaveChartButton
                      busy={exportingKey === 'rating'}
                      saved={savedKey === 'rating'}
                      onClick={() => {
                        const data = buildExportData();
                        void runPngExport('rating', () =>
                          exportHorizontalBarChartPng({
                            slug: 'cau-4-diem-hai-long',
                            title: 'Câu 4 · Phân bố điểm hài lòng (1–5 sao)',
                            subtitle: 'Tỷ lệ đánh giá trải nghiệm tổng thể khi thao tác trên Chốt Kèo.',
                            items: data.ratingItems,
                            totalResponses: analytics.total,
                            filterSummary,
                          })
                        );
                      }}
                    />
                  </div>
                  <div className="space-y-2.5">
                    {analytics.ratingDist.map((item) => (
                      <div key={item.star} className="flex items-center gap-3 text-xs">
                        <span className="w-12 font-mono font-bold text-slate-800 inline-flex items-center gap-1 shrink-0">
                          <span>{item.star}</span>
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        </span>
                        <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.star >= 4
                                ? 'bg-emerald-500'
                                : item.star === 3
                                  ? 'bg-amber-400'
                                  : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.pct)}%` }}
                          />
                        </div>
                        <span className="w-20 text-right font-mono font-semibold text-slate-700 tabular-nums shrink-0">
                          {item.count} ({item.pct.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Câu 6 · Ý định gửi link Chốt Kèo dùng lại
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Chỉ số đo mức độ hữu ích thực tế & khả năng giữ chân nhóm bạn.
                      </p>
                    </div>
                    <SaveChartButton
                      busy={exportingKey === 'reuse'}
                      saved={savedKey === 'reuse'}
                      onClick={() => {
                        const data = buildExportData();
                        void runPngExport('reuse', () =>
                          exportDonutChartPng({
                            slug: 'cau-6-y-dinh-dung-lai',
                            title: 'Câu 6 · Ý định gửi link Chốt Kèo dùng lại',
                            subtitle: 'Mức độ sẵn sàng tiếp tục sử dụng cho những buổi hẹn tiếp theo.',
                            ...data.reuseDonut,
                            totalResponses: analytics.total,
                            filterSummary,
                          })
                        );
                      }}
                    />
                  </div>
                  <SvgDonutChart
                    segments={analytics.reuseSegments}
                    centerValue={`${analytics.reusePositivePct.toFixed(0)}%`}
                    centerCaption="Muốn dùng lại"
                  />
                </div>
              </div>

              {/* Row 2: Top Friction Points Ranked Bar + Device Donut */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Câu 5 · Bảng xếp hạng điểm nghẽn / bước khó dùng nhất
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Sắp xếp giảm dần theo số lượt người dùng chọn để ưu tiên sửa đúng chỗ đau nhất.
                      </p>
                    </div>
                    <SaveChartButton
                      busy={exportingKey === 'friction'}
                      saved={savedKey === 'friction'}
                      onClick={() => {
                        const data = buildExportData();
                        void runPngExport('friction', () =>
                          exportHorizontalBarChartPng({
                            slug: 'cau-5-diem-nghen',
                            title: 'Câu 5 · Bảng xếp hạng điểm nghẽn / bước khó dùng nhất',
                            subtitle: 'Sắp xếp giảm dần theo số lượt người dùng phản ánh.',
                            items: data.frictionItems,
                            totalResponses: analytics.total,
                            filterSummary,
                          })
                        );
                      }}
                    />
                  </div>

                  <div className="space-y-2.5">
                    {analytics.frictionRanked.map((item, idx) => {
                      const isPositiveNone = item.value === 'none';
                      const isTopBottleneck = !isPositiveNone && idx === 0 && item.count > 0;
                      return (
                        <div key={item.value} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{item.label}</span>
                              {isTopBottleneck && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold shrink-0">
                                  Ưu tiên sửa #1
                                </span>
                              )}
                            </span>
                            <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                              {item.count}{' '}
                              <span className="font-normal text-slate-400">
                                ({item.pct.toFixed(0)}%)
                              </span>
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isPositiveNone
                                  ? 'bg-emerald-500'
                                  : isTopBottleneck
                                    ? 'bg-rose-600'
                                    : 'bg-orange-500'
                              }`}
                              style={{ width: `${Math.max(item.count > 0 ? 4 : 0, item.pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Câu 2 · Thiết bị & ứng dụng mở web
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Theo dõi tỷ lệ người dùng mở link trực tiếp trong Zalo / Messenger.
                      </p>
                    </div>
                    <SaveChartButton
                      busy={exportingKey === 'device'}
                      saved={savedKey === 'device'}
                      onClick={() => {
                        const data = buildExportData();
                        void runPngExport('device', () =>
                          exportDonutChartPng({
                            slug: 'cau-2-thiet-bi',
                            title: 'Câu 2 · Thiết bị & ứng dụng mở web',
                            subtitle: 'Tỷ lệ truy cập từ Zalo / Messenger, Mobile Web và Máy tính.',
                            ...data.deviceDonut,
                            totalResponses: analytics.total,
                            filterSummary,
                          })
                        );
                      }}
                    />
                  </div>
                  <SvgDonutChart
                    segments={analytics.deviceSegments}
                    centerValue={`${(
                      analytics.deviceSegments[0].pct + analytics.deviceSegments[1].pct
                    ).toFixed(0)}%`}
                    centerCaption="Dùng điện thoại"
                  />
                </div>
              </div>

              {/* Row 3: Q1 Mode + Q3 Completion + 14-Day Trend */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <HorizontalBarGroup
                    title="Câu 1 · Chế độ trải nghiệm"
                    subtitle="Phân bổ theo vai trò người dùng thử"
                    action={
                      <SaveChartButton
                        busy={exportingKey === 'mode'}
                        saved={savedKey === 'mode'}
                        onClick={() => {
                          const data = buildExportData();
                          void runPngExport('mode', () =>
                            exportHorizontalBarChartPng({
                              slug: 'cau-1-che-do',
                              title: 'Câu 1 · Chế độ trải nghiệm',
                              subtitle: 'Phân bổ vai trò người dùng khi trải nghiệm Chốt Kèo.',
                              items: data.modeItems,
                              totalResponses: analytics.total,
                              filterSummary,
                            })
                          );
                        }}
                      />
                    }
                    items={analytics.modeBreakdown}
                  />
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <HorizontalBarGroup
                    title="Câu 3 · Mức độ hoàn thành"
                    subtitle="Tỷ lệ đi trọn luồng tới bước chốt quán"
                    action={
                      <SaveChartButton
                        busy={exportingKey === 'completion'}
                        saved={savedKey === 'completion'}
                        onClick={() => {
                          const data = buildExportData();
                          void runPngExport('completion', () =>
                            exportHorizontalBarChartPng({
                              slug: 'cau-3-hoan-thanh',
                              title: 'Câu 3 · Mức độ hoàn thành chốt kèo',
                              subtitle: 'Tỷ lệ nhóm đi trọn luồng tới bước chốt quán.',
                              items: data.completionItems,
                              totalResponses: analytics.total,
                              filterSummary,
                            })
                          );
                        }}
                      />
                    }
                    items={analytics.completionBreakdown}
                  />
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        Lượng phản hồi 14 ngày gần nhất
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Nhịp độ gửi khảo sát theo từng ngày
                      </p>
                    </div>
                    <SaveChartButton
                      busy={exportingKey === 'trend'}
                      saved={savedKey === 'trend'}
                      onClick={() =>
                        void runPngExport('trend', () =>
                          exportDailyTrendChartPng({
                            buckets: analytics.dailyBuckets,
                            totalResponses: analytics.total,
                            filterSummary,
                          })
                        )
                      }
                    />
                  </div>

                  <div className="h-32 flex items-end gap-1.5 pt-4">
                    {analytics.dailyBuckets.map((bucket) => {
                      const heightPct =
                        bucket.count > 0
                          ? Math.max(12, Math.round((bucket.count / analytics.maxDailyCount) * 100))
                          : 4;
                      return (
                        <div
                          key={bucket.key}
                          title={`${bucket.label}: ${bucket.count} phiếu`}
                          className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
                        >
                          {bucket.count > 0 && (
                            <span className="text-[10px] font-mono font-bold text-slate-600 tabular-nums">
                              {bucket.count}
                            </span>
                          )}
                          <div
                            className={`w-full rounded-t-md transition-colors ${
                              bucket.count > 0
                                ? 'bg-orange-500 group-hover:bg-orange-600'
                                : 'bg-slate-100'
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 border-t border-slate-100 pt-1.5">
                    <span>{analytics.dailyBuckets[0]?.label}</span>
                    <span>{analytics.dailyBuckets[6]?.label}</span>
                    <span>Hôm nay</span>
                  </div>
                </div>
              </div>

              {/* Open Suggestions Highlight (Question 7) */}
              {analytics.openSuggestions.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Câu 7 · Góp ý chi tiết từ người dùng ({analytics.openSuggestions.length})
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Đọc trực tiếp đề xuất sửa đổi của người dùng thực tế.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {analytics.openSuggestions.slice(0, 8).map((row) => (
                      <div
                        key={row.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {row.rating}/5
                          </span>
                          <span className="text-slate-400 font-mono text-[11px]">
                            {new Date(row.created_at).toLocaleDateString('vi-VN')} ·{' '}
                            {getShortLabel(DEVICE_CONTEXT_OPTIONS, row.device_context)}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                          “{row.suggestion}”
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span>{getShortLabel(EXPERIENCE_MODE_OPTIONS, row.experience_mode)}</span>
                          {row.room_code && (
                            <span className="font-mono bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                              Phòng {row.room_code}
                            </span>
                          )}
                          {row.contact_info && (
                            <span className="text-orange-700 font-medium">
                              LH: {row.contact_info}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Detailed Table */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Bảng chi tiết tất cả phiếu ({filteredRows.length})
                  </h3>
                  <span className="text-xs text-slate-500">Mới nhất lên trên</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                        <th className="py-3 px-4 whitespace-nowrap">Thời gian</th>
                        <th className="py-3 px-3 whitespace-nowrap">Sao</th>
                        <th className="py-3 px-3 whitespace-nowrap">Vai trò & Thiết bị</th>
                        <th className="py-3 px-3 whitespace-nowrap">Kết quả & Dùng lại</th>
                        <th className="py-3 px-3 min-w-[180px]">Điểm bất tiện</th>
                        <th className="py-3 px-3 min-w-[220px]">Góp ý & Liên hệ</th>
                        {canDelete && <th className="py-3 px-3 text-right">Xóa</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50/70 align-top">
                          <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-500">
                            <div>{new Date(row.created_at).toLocaleDateString('vi-VN')}</div>
                            <div className="text-[11px] text-slate-400">
                              {new Date(row.created_at).toLocaleTimeString('vi-VN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono font-bold border ${
                                row.rating >= 4
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : row.rating === 3
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-rose-50 border-rose-200 text-rose-800'
                              }`}
                            >
                              {row.rating}★
                            </span>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap space-y-0.5">
                            <div className="font-semibold text-slate-800">
                              {getShortLabel(EXPERIENCE_MODE_OPTIONS, row.experience_mode)}
                            </div>
                            <div className="text-slate-500">
                              {getShortLabel(DEVICE_CONTEXT_OPTIONS, row.device_context)}
                            </div>
                            {row.user_agent_summary && (
                              <div className="text-[10px] font-mono text-slate-400">
                                {row.user_agent_summary}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap space-y-1">
                            <div className="font-semibold text-slate-800">
                              {getShortLabel(COMPLETED_FLOW_OPTIONS, row.completed_flow)}
                            </div>
                            <div
                              className={`text-[11px] font-semibold ${
                                row.would_reuse === 'definitely'
                                  ? 'text-emerald-700'
                                  : row.would_reuse === 'maybe'
                                    ? 'text-amber-700'
                                    : 'text-rose-700'
                              }`}
                            >
                              Dùng lại: {getShortLabel(WOULD_REUSE_OPTIONS, row.would_reuse)}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex flex-wrap gap-1">
                              {(row.friction_points ?? []).length === 0 ? (
                                <span className="text-slate-400">—</span>
                              ) : (
                                row.friction_points.map((fp) => {
                                  const label =
                                    FRICTION_POINT_OPTIONS.find((o) => o.value === fp)?.label ?? fp;
                                  return (
                                    <span
                                      key={fp}
                                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                        fp === 'none'
                                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                          : 'bg-orange-50 border-orange-200 text-orange-800'
                                      }`}
                                    >
                                      {label}
                                    </span>
                                  );
                                })
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 space-y-1">
                            {row.suggestion ? (
                              <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                                {row.suggestion}
                              </p>
                            ) : (
                              <span className="text-slate-400">Không có ghi chú thêm</span>
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              {row.contact_info && (
                                <span className="text-orange-700 font-semibold">
                                  {row.contact_info}
                                </span>
                              )}
                              {row.room_code && (
                                <span className="font-mono text-slate-400">#{row.room_code}</span>
                              )}
                              <span className="font-mono text-slate-400">{row.page_context}</span>
                            </div>
                          </td>
                          {canDelete && (
                            <td className="py-3 px-3 text-right">
                              <button
                                type="button"
                                disabled={deletingId === row.id}
                                onClick={() => void handleDelete(row.id)}
                                aria-label="Xóa phiếu khảo sát"
                                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-400 inline-flex items-center justify-center disabled:opacity-40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
