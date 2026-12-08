import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { fetchAdminProfiles, updateAdminProfile } from '../../services/adminTaxonomyService';
import { ADMIN_ROLE_LABELS, AdminProfile, AdminRole } from '../../types/admin';

type RoleFilter = 'all' | AdminRole;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function AdminUsersPage() {
  const { isSuperAdmin, adminProfile: currentUser } = useAdminAuth();
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [guideOpen, setGuideOpen] = useState(false);

  const [editing, setEditing] = useState<AdminProfile | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<AdminRole>('editor');
  const [editActive, setEditActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const loadProfiles = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchAdminProfiles();
      setProfiles(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách tài khoản quản trị.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (isSuperAdmin) {
      void loadProfiles();
    } else {
      setLoading(false);
    }
  }, [isSuperAdmin, loadProfiles]);

  const filteredProfiles = useMemo(() => {
    const query = search.trim().toLowerCase();
    return profiles.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (!query) return true;
      return (
        p.display_name.toLowerCase().includes(query) ||
        p.email.toLowerCase().includes(query)
      );
    });
  }, [profiles, search, roleFilter]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto space-y-3">
        <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <h2 className="text-base font-bold text-slate-900">Chỉ dành cho Super Admin</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Quản lý tài khoản và phân quyền quản trị viên chỉ khả dụng với vai trò{' '}
          <strong>Super Admin</strong>.
        </p>
      </div>
    );
  }

  const openEdit = (profile: AdminProfile) => {
    setEditing(profile);
    setEditDisplayName(profile.display_name);
    setEditRole(profile.role);
    setEditActive(profile.is_active);
    setModalError('');
  };

  const isEditingSelf = Boolean(editing && currentUser && editing.user_id === currentUser.user_id);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    if (isEditingSelf && (editRole !== 'super_admin' || !editActive)) {
      setModalError(
        'Không thể tự hạ quyền hoặc tự khóa tài khoản Super Admin đang đăng nhập.'
      );
      return;
    }

    setSaving(true);
    setModalError('');
    try {
      const updated = await updateAdminProfile(editing.user_id, {
        display_name: editDisplayName,
        role: editRole,
        is_active: editActive,
      });
      setProfiles((prev) =>
        prev.map((row) => (row.user_id === updated.user_id ? updated : row))
      );
      setFeedback({
        type: 'success',
        message: `Đã cập nhật quyền cho ${updated.display_name || updated.email}.`,
      });
      setEditing(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Không thể cập nhật tài khoản.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Đóng thông báo"
            className="p-1 rounded-lg hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên hiển thị hoặc email..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'super_admin', label: 'Super Admin' },
                  { id: 'editor', label: 'Editor' },
                  { id: 'viewer', label: 'Viewer' },
                ] as { id: RoleFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRoleFilter(opt.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    roleFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadProfiles()}
              disabled={loading}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-red-500 mx-auto" />
            <p className="text-sm font-medium text-slate-900">{error}</p>
            <button
              type="button"
              onClick={() => void loadProfiles()}
              className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              Thử lại
            </button>
          </div>
        ) : loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredProfiles.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-900">Không có tài khoản phù hợp</p>
            <p className="text-xs text-slate-500">Thử thay đổi bộ lọc vai trò hoặc từ khóa.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Quản trị viên</th>
                  <th className="py-3 px-4">Vai trò</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Ngày thêm</th>
                  <th className="py-3 px-4 text-right w-24">Phân quyền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProfiles.map((profile) => {
                  const isSelf = currentUser?.user_id === profile.user_id;
                  return (
                    <tr key={profile.user_id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4 align-middle">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900">
                            {profile.display_name || 'Chưa đặt tên'}
                          </p>
                          {isSelf && (
                            <span className="text-[11px] font-medium text-orange-700">
                              (Bạn)
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-xs text-slate-500 mt-0.5">{profile.email}</p>
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <span className="text-xs font-semibold text-slate-800">
                          {ADMIN_ROLE_LABELS[profile.role]}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <span
                          className={`text-xs font-medium ${
                            profile.is_active ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {profile.is_active ? 'Đang hoạt động' : 'Đã tạm khóa'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-middle hidden sm:table-cell font-mono tabular-nums text-xs text-slate-500">
                        {formatDateTime(profile.created_at)}
                      </td>

                      <td className="py-3.5 px-4 align-middle text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(profile)}
                          aria-label={`Chỉnh sửa quyền ${profile.email}`}
                          className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Sửa</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Secure Guide for Inviting / Creating New Admin Users */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setGuideOpen((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Terminal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                Thêm tài khoản quản trị mới an toàn (Edge Function)
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Tạo user Auth trên server bằng SUPABASE_SERVICE_ROLE_KEY, không bao giờ để lộ khóa ở
                trình duyệt.
              </p>
            </div>
          </div>
          {guideOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
          )}
        </button>

        {guideOpen && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 text-sm text-slate-700">
            <p className="text-xs text-slate-600 leading-relaxed">
              Dự án đã kèm sẵn Edge Function tại{' '}
              <span className="font-mono text-slate-900">
                supabase/functions/create-admin-user/index.ts
              </span>
              . Hàm này tự động xác minh JWT của người gọi phải là <strong>super_admin</strong> đang
              hoạt động, sau đó mới dùng Service Role Key trên server để tạo tài khoản mới và gán
              quyền vào <span className="font-mono text-slate-900">admin_profiles</span>.
            </p>
            <div className="rounded-xl bg-slate-900 text-slate-100 p-4 font-mono text-xs overflow-x-auto space-y-1.5">
              <p className="text-slate-400"># 1. Deploy Edge Function lên Supabase</p>
              <p>supabase functions deploy create-admin-user</p>
              <p className="text-slate-400 pt-2"># 2. Gọi API kèm JWT của Super Admin</p>
              <p>
                {`POST https://<project-ref>.supabase.co/functions/v1/create-admin-user`}
              </p>
              <p>{`Body: { "email": "editor@chotkeo.vn", "password": "...", "display_name": "Lan Editor", "role": "editor" }`}</p>
            </div>
            <p className="text-xs text-slate-500">
              Hoặc bạn có thể tạo user trực tiếp trong Supabase Dashboard → Authentication → Users,
              sau đó chèn dòng tương ứng vào bảng <span className="font-mono">public.admin_profiles</span>.
            </p>
          </div>
        )}
      </div>

      {/* Edit Role / Status Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-admin-title"
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-orange-600" />
                <h2 id="edit-admin-title" className="text-base font-bold text-slate-900">
                  Cập nhật quyền quản trị
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Đóng"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
                Email: <span className="font-mono font-medium text-slate-900">{editing.email}</span>
              </div>

              {modalError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-display-name"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Tên hiển thị
                </label>
                <input
                  id="admin-display-name"
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-role-select"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Vai trò (RBAC)
                </label>
                <select
                  id="admin-role-select"
                  value={editRole}
                  disabled={isEditingSelf}
                  onChange={(e) => setEditRole(e.target.value as AdminRole)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="super_admin">Super Admin — Toàn quyền hệ thống</option>
                  <option value="editor">Biên tập viên (Editor) — Quản lý nội dung</option>
                  <option value="viewer">Chỉ xem (Viewer) — Không có quyền ghi</option>
                </select>
                {isEditingSelf && (
                  <p className="mt-1 text-xs text-slate-500">
                    Bị khóa đổi vai trò trên chính tài khoản Super Admin đang đăng nhập để tránh tự
                    mất quyền quản trị.
                  </p>
                )}
              </div>

              <label
                className={`flex items-center gap-2.5 h-11 px-3.5 rounded-xl border border-slate-200 ${
                  isEditingSelf ? 'bg-slate-100 opacity-70 cursor-not-allowed' : 'bg-slate-50 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={editActive}
                  disabled={isEditingSelf}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="w-4 h-4 rounded accent-orange-600"
                />
                <span className="text-sm font-medium text-slate-800">
                  Cho phép đăng nhập (is_active)
                </span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  disabled={saving}
                  className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Lưu thay đổi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
