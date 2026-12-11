import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExpenseCategoryId,
  MemberRecord,
  RoomData,
  TripExpenseItem,
  TripPlannerData,
} from '../../types/room';
import {
  calculateBudgetSummary,
  copyToClipboard,
  formatVnd,
  parseVndInput,
} from '../../utils/calculations';
import {
  buildSettlementShareText,
  calculateExpenseSettlements,
  EXPENSE_CATEGORIES,
} from '../../utils/tripPlanner';

interface ExpensesTabProps {
  room: RoomData;
  planner: TripPlannerData;
  currentMember: MemberRecord;
  canEditBudget: boolean;
  onUpdatePlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
}

export function ExpensesTab({
  room,
  planner,
  canEditBudget,
  onUpdatePlanner,
}: ExpensesTabProps) {
  const memberCount = Math.max(1, room.members.length);

  const [showAddForm, setShowAddForm] = useState(planner.expenses.length === 0);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategoryId>('food');
  const [estimatedRaw, setEstimatedRaw] = useState('');
  const [actualRaw, setActualRaw] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [note, setNote] = useState('');

  const [editingExpense, setEditingExpense] = useState<TripExpenseItem | null>(null);
  const [editEstRaw, setEditEstRaw] = useState('');
  const [editActRaw, setEditActRaw] = useState('');
  const [copiedSplit, setCopiedSplit] = useState(false);

  const liveBudget = useMemo(() => calculateBudgetSummary(room), [room]);

  const totals = useMemo(() => {
    const estimated = planner.expenses.reduce((s, e) => s + (e.estimatedVnd || 0), 0);
    const actual = planner.expenses.reduce((s, e) => s + (e.actualVnd || 0), 0);

    // Group fund = sum of submitted member budgets (privacy-preserving aggregate, never exposing individual numbers)
    const groupFundTotal =
      liveBudget.submittedCount > 0 && liveBudget.groupTotalVnd !== null
        ? liveBudget.groupTotalVnd
        : typeof planner.inheritedGroupTotalVnd === 'number'
          ? planner.inheritedGroupTotalVnd
          : planner.inheritedPerPersonBudgetVnd !== null
            ? planner.inheritedPerPersonBudgetVnd * memberCount
            : null;

    const budgetContributors =
      liveBudget.submittedCount > 0
        ? liveBudget.submittedCount
        : planner.inheritedBudgetSubmittedCount ?? memberCount;

    const avgPerPersonBudget =
      groupFundTotal !== null && budgetContributors > 0
        ? Math.round(groupFundTotal / budgetContributors)
        : null;

    const safePerPersonCeiling =
      liveBudget.submittedCount > 0 && liveBudget.sharedCeilingVnd !== null
        ? liveBudget.sharedCeilingVnd
        : planner.inheritedPerPersonBudgetVnd;

    const byCategory = EXPENSE_CATEGORIES.map((cat) => {
      const list = planner.expenses.filter((e) => e.category === cat.id);
      return {
        ...cat,
        count: list.length,
        estimated: list.reduce((s, e) => s + (e.estimatedVnd || 0), 0),
        actual: list.reduce((s, e) => s + (e.actualVnd || 0), 0),
      };
    }).filter((c) => c.count > 0);

    return {
      estimated,
      actual,
      estimatedPerPerson: Math.round(estimated / memberCount),
      actualPerPerson: Math.round(actual / memberCount),
      diffActualVsEstimated: actual - estimated,
      groupFundTotal,
      budgetContributors,
      avgPerPersonBudget,
      safePerPersonCeiling,
      byCategory,
    };
  }, [
    planner.expenses,
    planner.inheritedGroupTotalVnd,
    planner.inheritedBudgetSubmittedCount,
    planner.inheritedPerPersonBudgetVnd,
    liveBudget.submittedCount,
    liveBudget.groupTotalVnd,
    liveBudget.sharedCeilingVnd,
    memberCount,
  ]);

  const settlement = useMemo(
    () =>
      calculateExpenseSettlements(
        planner.expenses,
        room.members.map((m) => m.nickname)
      ),
    [planner.expenses, room.members]
  );

  const handleCopySettlement = async () => {
    const text = buildSettlementShareText(planner.tripTitle, settlement);
    const res = await copyToClipboard(text);
    if (res.ok) {
      setCopiedSplit(true);
      window.setTimeout(() => setCopiedSplit(false), 2400);
    }
  };

  const handleAddExpense = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: TripExpenseItem = {
      id: `exp-${Date.now().toString(36)}`,
      title: title.trim(),
      category,
      estimatedVnd: parseVndInput(estimatedRaw),
      actualVnd: parseVndInput(actualRaw),
      paidBy,
      note: note.trim(),
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      expenses: [...prev.expenses, item],
    }));
    setTitle('');
    setEstimatedRaw('');
    setActualRaw('');
    setNote('');
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editingExpense || !editingExpense.title.trim()) return;
    const updated: TripExpenseItem = {
      ...editingExpense,
      title: editingExpense.title.trim(),
      estimatedVnd: parseVndInput(editEstRaw),
      actualVnd: parseVndInput(editActRaw),
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      expenses: prev.expenses.map((it) => (it.id === updated.id ? updated : it)),
    }));
    setEditingExpense(null);
  };

  const handleDelete = (id: string) => {
    if (!canEditBudget) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((it) => it.id !== id),
    }));
  };

  const overGroupFund =
    totals.groupFundTotal !== null &&
    Math.max(totals.estimated, totals.actual) > totals.groupFundTotal;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Header & Financial Summary Strip */}
      <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 font-display">
              Chi phí & ngân sách
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>
                Tổng quỹ cộng gộp ẩn danh từ ngân sách nhóm · Không lộ mức chi riêng từng người.
              </span>
            </p>
          </div>

          {canEditBudget && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'Ẩn biểu mẫu' : 'Thêm khoản chi'}</span>
            </button>
          )}
        </div>

        {/* Unified 4-Metric Row separated by hairlines (No nested cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 border-t border-slate-100 pt-4">
          <div className="py-2 lg:py-0 lg:pr-5">
            <p className="text-xs text-slate-500">Tổng quỹ dự kiến</p>
            <p className="text-lg sm:text-xl font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
              {totals.groupFundTotal !== null
                ? formatVnd(totals.groupFundTotal)
                : 'Chưa đặt'}
            </p>
            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
              {totals.avgPerPersonBudget !== null
                ? `TB ~${formatVnd(totals.avgPerPersonBudget)}/người (${totals.budgetContributors}/${memberCount} nhập)`
                : `${memberCount} thành viên`}
            </p>
            {totals.safePerPersonCeiling !== null && totals.safePerPersonCeiling > 0 && (
              <p className="text-[10px] font-mono text-emerald-700 tabular-nums mt-0.5">
                Ngưỡng an toàn: {formatVnd(totals.safePerPersonCeiling)}/người
              </p>
            )}
          </div>

          <div className="py-2 lg:py-0 lg:px-5">
            <p className="text-xs text-slate-500">Tổng dự kiến</p>
            <p className="text-lg sm:text-xl font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
              {formatVnd(totals.estimated)}
            </p>
            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
              ~{formatVnd(totals.estimatedPerPerson)} / người
            </p>
          </div>

          <div className="py-2 lg:py-0 lg:px-5">
            <p className="text-xs text-slate-500">Thực tế đã chi</p>
            <p className="text-lg sm:text-xl font-mono font-extrabold text-orange-600 tabular-nums mt-0.5">
              {formatVnd(totals.actual)}
            </p>
            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
              ~{formatVnd(totals.actualPerPerson)} / người
            </p>
          </div>

          <div className="py-2 lg:py-0 lg:pl-5">
            <p className="text-xs text-slate-500">Trạng thái</p>
            <p
              className={`text-lg sm:text-xl font-mono font-extrabold tabular-nums mt-0.5 ${
                totals.diffActualVsEstimated > 0
                  ? 'text-rose-700'
                  : totals.actual === 0
                    ? 'text-slate-400'
                    : 'text-emerald-700'
              }`}
            >
              {totals.actual === 0
                ? 'Chưa chi'
                : totals.diffActualVsEstimated > 0
                  ? `+${formatVnd(totals.diffActualVsEstimated)}`
                  : `-${formatVnd(Math.abs(totals.diffActualVsEstimated))}`}
            </p>
            <p
              className={`text-[11px] font-semibold ${
                overGroupFund ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {overGroupFund
                ? 'Vượt tổng quỹ nhóm'
                : totals.groupFundTotal !== null
                  ? 'Trong tổng quỹ nhóm'
                  : 'Đang theo dõi'}
            </p>
          </div>
        </div>

        {/* Inline Category Summary Line (only when categories have entries) */}
        {totals.byCategory.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t border-slate-100 text-xs text-slate-600">
            {totals.byCategory.map((cat) => (
              <span key={cat.id} className="inline-flex items-baseline gap-1.5">
                <span className="font-semibold text-slate-800">{cat.label}:</span>
                <span className="font-mono tabular-nums">
                  {formatVnd(cat.actual > 0 ? cat.actual : cat.estimated)}
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Clean Add Form */}
      {canEditBudget && showAddForm && (
        <form
          onSubmit={handleAddExpense}
          className="px-5 sm:px-6 py-4 bg-slate-50/70 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-4 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Tên khoản chi <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Thuê xe, Homestay, Bữa tối..."
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">Hạng mục</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategoryId)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-sm"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">Dự kiến (₫)</label>
            <input
              type="text"
              inputMode="numeric"
              value={estimatedRaw}
              onChange={(e) => setEstimatedRaw(e.target.value)}
              placeholder="500000"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">Thực tế (₫)</label>
            <input
              type="text"
              inputMode="numeric"
              value={actualRaw}
              onChange={(e) => setActualRaw(e.target.value)}
              placeholder="0"
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">Người ứng</label>
            <select
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="">Chưa ứng</option>
              {room.members.map((m) => (
                <option key={m.id} value={m.nickname}>
                  {m.nickname}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-9 space-y-1">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú thêm (tùy chọn): đã cọc bao nhiêu, cách chia..."
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Lưu khoản chi</span>
            </button>
          </div>
        </form>
      )}

      {/* Expense Ledger Table */}
      {planner.expenses.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          Chưa có khoản chi nào. Hãy thêm các khoản dự kiến như di chuyển, lưu trú, ăn uống để
          ước tính chi phí mỗi người.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <th className="py-3 px-5">Khoản chi</th>
                <th className="py-3 px-3">Hạng mục</th>
                <th className="py-3 px-3 text-right">Dự kiến</th>
                <th className="py-3 px-3 text-right">Thực tế</th>
                <th className="py-3 px-3">Người chi</th>
                <th className="py-3 px-5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {planner.expenses.map((item) => {
                const catLabel =
                  EXPENSE_CATEGORIES.find((c) => c.id === item.category)?.label || item.category;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-5">
                      <p className="font-semibold text-slate-900">{item.title}</p>
                      {item.note && <p className="text-xs text-slate-500">{item.note}</p>}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {catLabel}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-900 tabular-nums whitespace-nowrap">
                      {formatVnd(item.estimatedVnd)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-orange-700 tabular-nums whitespace-nowrap">
                      {item.actualVnd > 0 ? formatVnd(item.actualVnd) : '—'}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                      {item.paidBy || '—'}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense({ ...item });
                            setEditEstRaw(String(item.estimatedVnd || 0));
                            setEditActRaw(String(item.actualVnd || 0));
                          }}
                          aria-label={`Sửa ${item.title}`}
                          className="w-8 h-8 rounded-lg text-slate-500 hover:text-orange-700 hover:bg-orange-50 inline-flex items-center justify-center"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {canEditBudget && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            aria-label={`Xóa ${item.title}`}
                            className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Automatic Bill Split / Settlement ("Ai chuyển cho ai") */}
      {totals.actual > 0 && (
        <div className="p-5 sm:p-6 border-t border-slate-100 bg-slate-50/50 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                Chia tiền tự động (Ai chuyển cho ai)
              </h4>
              <p className="text-xs text-slate-500">
                Chia đều {formatVnd(settlement.totalTrackedActualVnd)} cho {settlement.balances.length}{' '}
                người ({formatVnd(settlement.sharePerPersonVnd)}/người) dựa trên cột Người chi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopySettlement()}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap transition-colors"
            >
              {copiedSplit ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedSplit ? 'Đã sao chép' : 'Sao chép bảng chia tiền'}</span>
            </button>
          </div>

          {settlement.unassignedActualVnd > 0 && (
            <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              Có {formatVnd(settlement.unassignedActualVnd)} thực tế đã chi chưa chọn Người ứng — hãy
              cập nhật Người chi để tính bù trừ đầy đủ.
            </p>
          )}

          {/* Member Balances */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {settlement.balances.map((b) => (
              <div
                key={b.name}
                className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">{b.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                    Đã ứng: {formatVnd(b.paidVnd)}
                  </p>
                </div>
                <span
                  className={`text-xs font-mono font-bold tabular-nums whitespace-nowrap ${
                    b.netVnd > 500
                      ? 'text-emerald-700'
                      : b.netVnd < -500
                        ? 'text-rose-700'
                        : 'text-slate-500'
                  }`}
                >
                  {b.netVnd > 500
                    ? `+${formatVnd(b.netVnd)}`
                    : b.netVnd < -500
                      ? `-${formatVnd(Math.abs(b.netVnd))}`
                      : 'Đủ phần'}
                </span>
              </div>
            ))}
          </div>

          {/* Minimal Transfer Instructions */}
          {settlement.transfers.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Đề xuất chuyển khoản gọn nhất:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {settlement.transfers.map((t, idx) => (
                  <div
                    key={`${t.from}-${t.to}-${idx}`}
                    className="rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 min-w-0">
                      <span className="truncate">{t.from}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      <span className="truncate">{t.to}</span>
                    </span>
                    <span className="font-mono font-extrabold text-orange-700 tabular-nums whitespace-nowrap">
                      {formatVnd(t.amountVnd)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            settlement.totalTrackedActualVnd > 0 && (
              <p className="text-xs font-semibold text-emerald-700">
                Mọi người đã chi cân bằng, không cần chuyển khoản thêm.
              </p>
            )
          )}
        </div>
      )}

      {/* Edit Expense Modal */}
      {editingExpense && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingExpense(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-slate-900">Cập nhật khoản chi</h3>
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Tên khoản chi</label>
                <input
                  type="text"
                  required
                  disabled={!canEditBudget}
                  value={editingExpense.title}
                  onChange={(e) =>
                    setEditingExpense({ ...editingExpense, title: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm disabled:bg-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Dự kiến (₫)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    disabled={!canEditBudget}
                    value={editEstRaw}
                    onChange={(e) => setEditEstRaw(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums disabled:bg-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Thực tế (₫)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editActRaw}
                    onChange={(e) => setEditActRaw(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Người ứng chi</label>
                <select
                  value={editingExpense.paidBy}
                  onChange={(e) =>
                    setEditingExpense({ ...editingExpense, paidBy: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="">Chưa ứng</option>
                  {room.members.map((m) => (
                    <option key={m.id} value={m.nickname}>
                      {m.nickname}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Ghi chú</label>
                <input
                  type="text"
                  value={editingExpense.note}
                  onChange={(e) =>
                    setEditingExpense({ ...editingExpense, note: e.target.value })
                  }
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingExpense(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
