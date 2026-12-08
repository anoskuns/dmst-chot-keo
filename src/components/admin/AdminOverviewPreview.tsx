import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  MapPin,
  Plus,
  RefreshCw,
  Video,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { navigateTo } from '../../lib/navigation';
import {
  AdminDashboardSnapshot,
  AnalyticsRangeDays,
  DailyAnalyticsPoint,
  fetchAdminDashboardSnapshot,
} from '../../services/adminAnalyticsService';
import { PUBLISH_STATUS_LABELS, PublishStatus, VIDEO_SOURCE_LABELS } from '../../types/admin';

function statusTextColor(status: PublishStatus): string {
  if (status === 'published') return 'text-emerald-700';
  if (status === 'draft') return 'text-amber-700';
  return 'text-slate-500';
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export function AdminOverviewPreview() {
  const { canEdit } = useAdminAuth();
  const [rangeDays, setRangeDays] = useState<AnalyticsRangeDays>(7);
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hoveredDay, setHoveredDay] = useState<DailyAnalyticsPoint | null>(null);

  const loadSnapshot = useCallback(async (days: AnalyticsRangeDays) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminDashboardSnapshot(days);
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải thống kê tổng quan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot(rangeDays);
  }, [loadSnapshot, rangeDays]);

  const maxDailyValue = useMemo(() => {
    if (!snapshot) return 1;
    let maxVal = 1;
    for (const pt of snapshot.dailyTrend) {
      maxVal = Math.max(maxVal, pt.impressions, pt.likes, pt.skips);
    }
    return maxVal;
  }, [snapshot]);

  const hasAnyAnalytics = useMemo(() => {
    if (!snapshot) return false;
    const t = snapshot.analyticsTotals;
    return t.impressions + t.likes + t.skips + t.openMaps > 0;
  }, [snapshot]);

  const maxAreaCount = useMemo(() => {
    if (!snapshot || snapshot.areaDistribution.length === 0) return 1;
    return Math.max(1, ...snapshot.areaDistribution.map((a) => a.totalCount));
  }, [snapshot]);

  const kpis = [
    {
      label: 'Địa điểm đã xuất bản',
      value: snapshot?.counts.placesPublished ?? 0,
      sub: snapshot
        ? `${snapshot.counts.placesDraft} nháp · ${snapshot.counts.placesArchived} lưu trữ`
        : '—',
    },
    {
      label: 'Video review đã xuất bản',
      value: snapshot?.counts.videosPublished ?? 0,
      sub: snapshot
        ? `${snapshot.counts.videosDraft} video nháp · ${snapshot.counts.areasActive} khu vực`
        : '—',
    },
    {
      label: 'Lượt hiển thị thẻ quẹt',
      value: snapshot?.analyticsTotals.impressions ?? 0,
      sub: snapshot
        ? `${snapshot.analyticsTotals.openMaps.toLocaleString('vi-VN')} lượt mở Google Maps`
        : '—',
    },
    {
      label: 'Lượt thích Tinder Swipe',
      value: snapshot?.analyticsTotals.likes ?? 0,
      sub: snapshot
        ? `Tỷ lệ thích ${snapshot.analyticsTotals.likeRatePct}% · ${snapshot.analyticsTotals.skips.toLocaleString('vi-VN')} bỏ qua`
        : '—',
    },
  ];

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSnapshot(rangeDays)}
            className="h-9 px-3 rounded-lg bg-white border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-100/50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Khoảng thời gian thống kê"
          className="inline-flex bg-slate-200/70 p-1 rounded-xl self-start"
        >
          {(
            [
              { id: 7, label: '7 ngày qua' },
              { id: 30, label: '30 ngày qua' },
              { id: 0, label: 'Tất cả' },
            ] as { id: AnalyticsRangeDays; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={rangeDays === opt.id}
              onClick={() => setRangeDays(opt.id)}
              className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                rangeDays === opt.id
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadSnapshot(rangeDays)}
            disabled={loading}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => navigateTo('/admin/places/new')}
              className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm địa điểm</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Primary KPI Strip */}
      <section aria-label="Chỉ số tổng quan">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((kpi) => (
            <div
              key={kpi.label}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
            >
              <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
              {loading ? (
                <div className="mt-3 space-y-2">
                  <div className="h-8 w-16 rounded-md bg-slate-100 animate-pulse" />
                  <div className="h-3.5 w-32 rounded bg-slate-100 animate-pulse" />
                </div>
              ) : (
                <>
                  <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums tracking-tight">
                    {kpi.value.toLocaleString('vi-VN')}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">{kpi.sub}</p>
                </>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Daily Engagement Trend Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Xu hướng tương tác theo ngày</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dữ liệu thực tế từ lượt xem thẻ, quẹt thích và bỏ qua trên User Web App.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" />
              <span>Hiển thị</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-orange-600" />
              <span>Thích</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-500" />
              <span>Bỏ qua</span>
            </span>
          </div>
        </div>

        {loading ? (
          <div className="h-52 rounded-lg bg-slate-100 animate-pulse" />
        ) : !hasAnyAnalytics ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-xl">
            <BarChart3 className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              Chưa có sự kiện tương tác nào trong khoảng thời gian này
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Khi người dùng xem hoặc quẹt các địa điểm đã xuất bản trên Chốt Kèo, biểu đồ tương tác
              thực tế sẽ tự động cập nhật tại đây.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Interactive hover readout */}
            <div className="min-h-6 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono tabular-nums border-b border-slate-100 pb-2">
              {hoveredDay ? (
                <>
                  <span className="font-semibold text-slate-900">Ngày {hoveredDay.label}</span>
                  <span>
                    Hiển thị: {hoveredDay.impressions} · Thích: {hoveredDay.likes} · Bỏ qua:{' '}
                    {hoveredDay.skips} · Mở Maps: {hoveredDay.openMaps}
                  </span>
                </>
              ) : (
                <span className="font-sans text-slate-500">
                  Di chuột vào từng cột ngày để xem chi tiết số liệu.
                </span>
              )}
            </div>

            <div className="h-52 flex items-end gap-1.5 sm:gap-2.5 pt-2">
              {(snapshot?.dailyTrend ?? []).map((pt) => {
                const impH = Math.round((pt.impressions / maxDailyValue) * 100);
                const likeH = Math.round((pt.likes / maxDailyValue) * 100);
                const skipH = Math.round((pt.skips / maxDailyValue) * 100);
                const isHovered = hoveredDay?.dateIso === pt.dateIso;

                return (
                  <div
                    key={pt.dateIso}
                    onMouseEnter={() => setHoveredDay(pt)}
                    onMouseLeave={() => setHoveredDay(null)}
                    className={`flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1.5 rounded-lg px-0.5 py-1 transition-colors ${
                      isHovered ? 'bg-slate-50' : ''
                    }`}
                  >
                    <div className="w-full flex-1 flex items-end justify-center gap-0.5 sm:gap-1 max-w-[44px]">
                      <div
                        className="flex-1 bg-slate-300 rounded-t-xs transition-all"
                        style={{ height: `${pt.impressions > 0 ? Math.max(6, impH) : 2}%` }}
                        title={`${pt.label} · Hiển thị: ${pt.impressions}`}
                      />
                      <div
                        className="flex-1 bg-orange-600 rounded-t-xs transition-all"
                        style={{ height: `${pt.likes > 0 ? Math.max(6, likeH) : 2}%` }}
                        title={`${pt.label} · Thích: ${pt.likes}`}
                      />
                      <div
                        className="flex-1 bg-slate-500 rounded-t-xs transition-all"
                        style={{ height: `${pt.skips > 0 ? Math.max(6, skipH) : 2}%` }}
                        title={`${pt.label} · Bỏ qua: ${pt.skips}`}
                      />
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 truncate max-w-full">
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 2-Column Breakdown: Top Places + Area Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Engaged Places */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Top địa điểm được yêu thích</h2>
            <button
              type="button"
              onClick={() => navigateTo('/admin/places')}
              className="text-xs font-semibold text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Tất cả địa điểm</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (snapshot?.topPlaces.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Chưa có dữ liệu lượt quẹt nào cho địa điểm đã xuất bản.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 px-4">Địa điểm</th>
                    <th className="py-2.5 px-3 text-right">Hiển thị</th>
                    <th className="py-2.5 px-3 text-right">Thích</th>
                    <th className="py-2.5 px-3 text-right">Tỷ lệ</th>
                    <th className="py-2.5 px-4 text-right">Maps</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {snapshot!.topPlaces.map((item) => (
                    <tr key={item.placeId} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() =>
                            navigateTo(`/admin/places/${encodeURIComponent(item.placeId)}`)
                          }
                          className="font-semibold text-slate-900 hover:text-orange-700 text-left block truncate max-w-[200px]"
                        >
                          {item.name}
                        </button>
                        <span className="text-[11px] text-slate-500">{item.areaName}</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {item.impressions}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-orange-700">
                        {item.likes}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {item.likeRatePct}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {item.openMaps}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Places by Area Distribution */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Phân bố theo khu vực</h2>
            <button
              type="button"
              onClick={() => navigateTo('/admin/categories')}
              className="text-xs font-semibold text-orange-600 hover:text-orange-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Khu vực</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-5 space-y-3.5">
            {loading ? (
              [1, 2, 3, 4].map((n) => (
                <div key={n} className="h-8 rounded-lg bg-slate-100 animate-pulse" />
              ))
            ) : (snapshot?.areaDistribution.length ?? 0) === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">Chưa có khu vực nào.</p>
            ) : (
              snapshot!.areaDistribution.slice(0, 7).map((area) => {
                const pubPct = Math.round((area.publishedCount / maxAreaCount) * 100);
                const totalPct = Math.round((area.totalCount / maxAreaCount) * 100);
                return (
                  <div key={area.areaId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800 truncate">{area.areaName}</span>
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">
                        <strong className="text-slate-900">{area.publishedCount}</strong> /{' '}
                        {area.totalCount}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden relative">
                      <div
                        className="absolute inset-y-0 left-0 bg-slate-300 rounded-full"
                        style={{ width: `${totalPct}%` }}
                      />
                      <div
                        className="absolute inset-y-0 left-0 bg-orange-600 rounded-full"
                        style={{ width: `${pubPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Recent Updates: Places & Videos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-slate-400" />
              <h2 className="text-sm font-bold text-slate-900">Địa điểm cập nhật gần đây</h2>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('/admin/places')}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Xem tất cả
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (snapshot?.recentPlaces.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Chưa có địa điểm nào.</div>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {snapshot!.recentPlaces.map((item) => (
                <li
                  key={item.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => navigateTo(`/admin/places/${encodeURIComponent(item.id)}`)}
                    className="min-w-0 text-left flex-1"
                  >
                    <p className="font-semibold text-slate-900 hover:text-orange-700 truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{item.areaName}</p>
                  </button>
                  <div className="text-right shrink-0">
                    <p className={`text-xs font-semibold ${statusTextColor(item.status)}`}>
                      {PUBLISH_STATUS_LABELS[item.status]}
                    </p>
                    <p className="font-mono tabular-nums text-[11px] text-slate-400 mt-0.5">
                      {formatShortDate(item.updatedAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-slate-400" />
              <h2 className="text-sm font-bold text-slate-900">Video Review cập nhật gần đây</h2>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('/admin/videos')}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Xem tất cả
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : (snapshot?.recentVideos.length ?? 0) === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Chưa có video review nào.</div>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {snapshot!.recentVideos.map((vid) => (
                <li
                  key={vid.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => navigateTo('/admin/videos')}
                    className="min-w-0 text-left flex-1"
                  >
                    <p className="font-semibold text-slate-900 hover:text-orange-700 truncate">
                      {vid.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {vid.placeName} · {VIDEO_SOURCE_LABELS[vid.sourceType]}
                    </p>
                  </button>
                  <div className="text-right shrink-0">
                    <p className={`text-xs font-semibold ${statusTextColor(vid.status)}`}>
                      {PUBLISH_STATUS_LABELS[vid.status]}
                    </p>
                    <p className="font-mono tabular-nums text-[11px] text-slate-400 mt-0.5">
                      {formatShortDate(vid.updatedAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
