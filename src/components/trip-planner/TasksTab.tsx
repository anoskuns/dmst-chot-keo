import { FormEvent, useMemo, useState } from 'react';
import { Calendar, Check, Pencil, Plus, Trash2, User, X } from 'lucide-react';
import { MemberRecord, RoomData, TripPlannerData, TripTaskItem } from '../../types/room';

interface TasksTabProps {
  room: RoomData;
  planner: TripPlannerData;
  currentMember: MemberRecord;
  isHost: boolean;
  onUpdatePlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
}

export function TasksTab({
  room,
  planner,
  currentMember,
  isHost,
  onUpdatePlanner,
}: TasksTabProps) {
  const [filter, setFilter] = useState<'all' | 'mine' | 'open' | 'done'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [assigneeName, setAssigneeName] = useState(currentMember.nickname);
  const [dueDate, setDueDate] = useState(planner.departureDateIso);
  const [note, setNote] = useState('');

  const [editingTask, setEditingTask] = useState<TripTaskItem | null>(null);

  const totalCount = planner.tasks.length;
  const doneCount = planner.tasks.filter((t) => t.completed).length;

  const filteredTasks = useMemo(() => {
    return planner.tasks.filter((task) => {
      if (filter === 'open') return !task.completed;
      if (filter === 'done') return task.completed;
      if (filter === 'mine') {
        return (
          !task.assigneeName ||
          task.assigneeName.toLowerCase() === currentMember.nickname.toLowerCase()
        );
      }
      return true;
    });
  }, [planner.tasks, filter, currentMember.nickname]);

  const canToggleTask = (task: TripTaskItem) => {
    if (isHost) return true;
    if (!task.assigneeName) return true;
    return task.assigneeName.toLowerCase() === currentMember.nickname.toLowerCase();
  };

  const handleToggleTask = (task: TripTaskItem) => {
    if (!canToggleTask(task)) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id ? { ...t, completed: !t.completed } : t
      ),
    }));
  };

  const handleAddTask = (e: FormEvent) => {
    e.preventDefault();
    if (!isHost || !title.trim()) return;
    const item: TripTaskItem = {
      id: `task-${Date.now().toString(36)}`,
      title: title.trim(),
      assigneeName,
      dueDate,
      completed: false,
      note: note.trim(),
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      tasks: [...prev.tasks, item],
    }));
    setTitle('');
    setNote('');
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!isHost || !editingTask || !editingTask.title.trim()) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === editingTask.id ? { ...editingTask, title: editingTask.title.trim() } : t
      ),
    }));
    setEditingTask(null);
  };

  const handleDeleteTask = (taskId: string) => {
    if (!isHost) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Header & Filter Bar */}
      <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 font-display">
              Phân công chuẩn bị
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {doneCount}/{totalCount} việc đã hoàn thành
            </p>
          </div>

          {isHost && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'Ẩn biểu mẫu' : 'Giao nhiệm vụ'}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          {(
            [
              { id: 'all', label: `Tất cả (${totalCount})` },
              { id: 'mine', label: 'Việc của tôi' },
              { id: 'open', label: `Chưa xong (${totalCount - doneCount})` },
              { id: 'done', label: `Đã xong (${doneCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                filter === f.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsible Host Add Task Form */}
      {isHost && showAddForm && (
        <form
          onSubmit={handleAddTask}
          className="px-5 sm:px-6 py-4 bg-slate-50/70 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-5 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">
              Tên nhiệm vụ <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Đặt homestay, mua đồ nướng BBQ..."
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">Phụ trách</label>
            <select
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="">Cả nhóm</option>
              {room.members.map((m) => (
                <option key={m.id} value={m.nickname}>
                  {m.nickname}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-semibold text-slate-700">Thời hạn</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm</span>
            </button>
          </div>

          <div className="sm:col-span-12">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú chi tiết (tùy chọn)..."
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-sm"
            />
          </div>
        </form>
      )}

      {/* Task List */}
      <div className="divide-y divide-slate-100">
        {filteredTasks.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Không có nhiệm vụ nào trong mục này.
          </div>
        ) : (
          filteredTasks.map((task) => {
            const toggleable = canToggleTask(task);
            return (
              <div
                key={task.id}
                className="px-5 py-4 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={!toggleable}
                    onClick={() => handleToggleTask(task)}
                    aria-label={
                      task.completed ? 'Đánh dấu chưa hoàn thành' : 'Đánh dấu đã hoàn thành'
                    }
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      task.completed
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : toggleable
                          ? 'bg-white border-slate-300 hover:border-orange-500'
                          : 'bg-slate-100 border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    {task.completed && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <div className="min-w-0 space-y-1">
                    <p
                      className={`text-sm font-bold ${
                        task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </p>
                    {task.note && <p className="text-xs text-slate-500">{task.note}</p>}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <User className="w-3 h-3 text-slate-400" />
                        {task.assigneeName || 'Cả nhóm'}
                      </span>
                      {task.dueDate && (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {task.dueDate}
                        </span>
                      )}
                      <span
                        className={`font-semibold ${
                          task.completed ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {task.completed ? 'Đã xong' : 'Đang làm'}
                      </span>
                    </div>
                  </div>
                </div>

                {isHost && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingTask({ ...task })}
                      aria-label={`Sửa ${task.title}`}
                      className="w-8 h-8 rounded-lg text-slate-500 hover:text-orange-700 hover:bg-orange-50 inline-flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task.id)}
                      aria-label={`Xóa ${task.title}`}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Edit Task Modal */}
      {editingTask && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingTask(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Chỉnh sửa nhiệm vụ</h3>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Tên nhiệm vụ</label>
                <input
                  type="text"
                  required
                  value={editingTask.title}
                  onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Phụ trách</label>
                  <select
                    value={editingTask.assigneeName}
                    onChange={(e) =>
                      setEditingTask({ ...editingTask, assigneeName: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Cả nhóm</option>
                    {room.members.map((m) => (
                      <option key={m.id} value={m.nickname}>
                        {m.nickname}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Thời hạn</label>
                  <input
                    type="date"
                    value={editingTask.dueDate}
                    onChange={(e) => setEditingTask({ ...editingTask, dueDate: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Ghi chú</label>
                <input
                  type="text"
                  value={editingTask.note}
                  onChange={(e) => setEditingTask({ ...editingTask, note: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingTask(null)}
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
