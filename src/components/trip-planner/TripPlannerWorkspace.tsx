import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  FileDown,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import { BRAND_ASSETS } from '../../constants/brandAssets';
import {
  MemberRecord,
  PlannerProposal,
  PlannerTabId,
  RoomData,
  TripPlannerData,
} from '../../types/room';
import { copyToClipboard } from '../../utils/calculations';
import {
  buildTripPlannerShareSummary,
  exportTripPlannerToPdf,
  formatTripDurationLabel,
} from '../../utils/tripPlanner';
import { ExpensesTab } from './ExpensesTab';
import { ItineraryTab } from './ItineraryTab';
import { PackingTab } from './PackingTab';
import { TasksTab } from './TasksTab';
import { TripSummaryView } from './TripSummaryView';

interface TripPlannerWorkspaceProps {
  room: RoomData;
  planner: TripPlannerData;
  currentMember: MemberRecord;
  activeTab: PlannerTabId;
  onChangeTab: (tab: PlannerTabId) => void;
  onUpdatePlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
}

const PLANNER_TABS: Array<{
  id: 'itinerary' | 'expenses' | 'packing';
  stepNum: string;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { id: 'itinerary', stepNum: '1', label: 'Lịch trình', icon: CalendarDays },
  { id: 'expenses', stepNum: '2', label: 'Chi phí', icon: Wallet },
  { id: 'packing', stepNum: '3', label: 'Chuẩn bị', icon: Backpack },
];

const TAB_LABELS: Record<PlannerTabId, string> = {
  itinerary: 'Lịch trình',
  packing: 'Chuẩn bị (Đồ mang)',
  expenses: 'Chi phí',
  tasks: 'Chuẩn bị (Phân công)',
};

export function TripPlannerWorkspace({
  room,
  planner,
  currentMember,
  activeTab,
  onChangeTab,
  onUpdatePlanner,
}: TripPlannerWorkspaceProps) {
  const isHost = currentMember.isHost;
  const canEditItinerary = isHost && !planner.isFinalized;

  const [viewMode, setViewMode] = useState<'setup' | 'summary'>(() =>
    planner.isFinalized ? 'summary' : 'setup'
  );
  const [prepSubTab, setPrepSubTab] = useState<'packing' | 'tasks'>(() =>
    activeTab === 'tasks' ? 'tasks' : 'packing'
  );
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [copyStatus, setCopyStatus] = useState<string>('');
  const [pdfNotice, setPdfNotice] = useState<string>('');
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeTab === 'tasks') setPrepSubTab('tasks');
    else if (activeTab === 'packing') setPrepSubTab('packing');
  }, [activeTab]);

  useEffect(() => {
    if (!showMoreMenu) return;
    const onDocClick = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showMoreMenu]);

  const effectiveMainTab: 'itinerary' | 'expenses' | 'packing' =
    activeTab === 'tasks' ? 'packing' : activeTab;

  // Edit trip metadata modal (Host only)
  const [showEditTripModal, setShowEditTripModal] = useState(false);
  const [editTitle, setEditTitle] = useState(planner.tripTitle);
  const [editArea, setEditArea] = useState(planner.area);
  const [editDeparture, setEditDeparture] = useState(planner.departureDateIso);
  const [editNumDays, setEditNumDays] = useState(planner.numDays);

  // Member Change Proposal modal
  const [showProposalModal, setShowProposalModal] = useState(false);
  const [proposalSection, setProposalSection] = useState<PlannerTabId>(activeTab);
  const [proposalSummary, setProposalSummary] = useState('');
  const [proposalDetails, setProposalDetails] = useState('');

  const pendingProposals = planner.proposals.filter((p) => p.status === 'pending');

  const handleCopySummary = async () => {
    const text = buildTripPlannerShareSummary(room, planner);
    const res = await copyToClipboard(text);
    setCopyStatus(res.message);
    window.setTimeout(() => setCopyStatus(''), 3000);
  };

  const handleExportPdf = () => {
    const ok = exportTripPlannerToPdf(room, planner);
    setPdfNotice(
      ok
        ? 'Đã mở hộp thoại in — chọn “Lưu dưới dạng PDF” để tải lịch trình.'
        : 'Không thể tạo bản in PDF trên trình duyệt này.'
    );
    window.setTimeout(() => setPdfNotice(''), 4000);
  };

  const workspaceTopRef = useRef<HTMLElement | null>(null);

  const scrollToWorkspaceTop = () => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.requestAnimationFrame(() => {
      const el = workspaceTopRef.current;
      if (el) {
        const y = Math.max(0, window.scrollY + el.getBoundingClientRect().top - 76);
        window.scrollTo({ top: y, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      }
    });
  };

  const handleToggleFinalize = () => {
    if (!isHost) return;
    const willFinalize = !planner.isFinalized;
    onUpdatePlanner((prev) => ({
      ...prev,
      isFinalized: willFinalize,
      finalizedAt: willFinalize
        ? new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
        : undefined,
      finalizedBy: willFinalize ? currentMember.nickname : undefined,
    }));
    setViewMode(willFinalize ? 'summary' : 'setup');
    scrollToWorkspaceTop();
  };

  const handleSaveTripMeta = (e: FormEvent) => {
    e.preventDefault();
    if (!isHost || !editTitle.trim() || !editArea.trim()) return;
    const clampedDays = Math.max(1, Math.min(14, editNumDays));
    onUpdatePlanner((prev) => ({
      ...prev,
      tripTitle: editTitle.trim(),
      area: editArea.trim(),
      departureDateIso: editDeparture || prev.departureDateIso,
      numDays: clampedDays,
      itinerary: prev.itinerary.map((it) =>
        it.dayIndex >= clampedDays ? { ...it, dayIndex: clampedDays - 1 } : it
      ),
    }));
    setShowEditTripModal(false);
  };

  const handleSubmitProposal = (e: FormEvent) => {
    e.preventDefault();
    if (!proposalSummary.trim()) return;
    const newProposal: PlannerProposal = {
      id: `prop-${Date.now().toString(36)}`,
      authorMemberId: currentMember.id,
      authorNickname: currentMember.nickname,
      targetSection: proposalSection,
      summary: proposalSummary.trim(),
      details: proposalDetails.trim(),
      status: 'pending',
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      proposals: [newProposal, ...prev.proposals],
    }));
    setProposalSummary('');
    setProposalDetails('');
    setShowProposalModal(false);
  };

  const handleResolveProposal = (proposalId: string, status: 'accepted' | 'rejected') => {
    if (!isHost) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      proposals: prev.proposals.map((p) =>
        p.id === proposalId ? { ...p, status, resolvedBy: currentMember.nickname } : p
      ),
    }));
  };

  const packedDone = planner.packingList.filter((p) => p.checked).length;
  const tasksDone = planner.tasks.filter((t) => t.completed).length;

  return (
    <section ref={workspaceTopRef} className="scroll-mt-20 space-y-5 sm:space-y-6">
      {/* Slim Utility Bar in Summary Mode (avoids double-header clutter) OR Full Setup Header */}
      {viewMode === 'summary' ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-500">
            Trip Planner · {planner.isFinalized ? 'Đã hoàn thiện' : 'Đang xem tổng hợp'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditTitle(planner.tripTitle);
                    setEditArea(planner.area);
                    setEditDeparture(planner.departureDateIso);
                    setEditNumDays(planner.numDays);
                    setShowEditTripModal(true);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Sửa thông tin</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleFinalize}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    planner.isFinalized
                      ? 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }`}
                >
                  {planner.isFinalized ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Mở chỉnh sửa</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Chốt lịch trình</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
          {(copyStatus || pdfNotice) && (
            <p role="status" className="w-full text-xs font-semibold text-emerald-700">
              {copyStatus || pdfNotice}
            </p>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <img
                src={BRAND_ASSETS.scheduleNotepad}
                alt="Trip Planner"
                referrerPolicy="no-referrer"
                className="w-11 h-11 object-contain shrink-0 hidden sm:block mt-0.5"
              />
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                  <span className="font-semibold text-orange-600">Trip Planner</span>
                  <span aria-hidden="true">·</span>
                  <span className={planner.isFinalized ? 'font-semibold text-emerald-700' : ''}>
                    {planner.isFinalized ? 'Đã chốt lịch trình' : 'Đang lập kế hoạch'}
                  </span>
                </div>

                <h1 className="text-xl sm:text-3xl font-extrabold text-slate-900 font-display tracking-tight leading-snug">
                  {planner.tripTitle}
                </h1>

                <p className="text-xs sm:text-sm text-slate-600">
                  {planner.area} · {formatTripDurationLabel(planner.numDays)} · Khởi hành{' '}
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {planner.departureDateIso}
                  </span>
                  {planner.inheritedBudgetLabel ? ` · ${planner.inheritedBudgetLabel}` : ''}
                </p>
              </div>
            </div>

            {/* Compact Mobile-First Action Bar: 2 Main Buttons + Clean "..." Menu */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setViewMode('summary');
                  scrollToWorkspaceTop();
                }}
                className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-xl border bg-white border-slate-300 text-slate-800 hover:bg-slate-50 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Eye className="w-4 h-4 shrink-0" />
                <span>Xem tổng hợp</span>
              </button>

              {isHost ? (
                <button
                  type="button"
                  onClick={handleToggleFinalize}
                  className={`flex-1 sm:flex-initial min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    planner.isFinalized
                      ? 'bg-amber-100 hover:bg-amber-200 text-amber-950'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  }`}
                >
                  {planner.isFinalized ? (
                    <>
                      <Unlock className="w-4 h-4 shrink-0" />
                      <span>Mở sửa</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Hoàn thiện</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setProposalSection(activeTab);
                    setShowProposalModal(true);
                  }}
                  className="flex-1 sm:flex-initial min-h-[40px] px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 hover:bg-orange-100 text-orange-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <MessageSquarePlus className="w-4 h-4 shrink-0" />
                  <span>Đề xuất</span>
                </button>
              )}

              {/* Overflow Menu for Secondary Actions (Edit Meta / Copy / PDF) */}
              <div ref={moreMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowMoreMenu((prev) => !prev)}
                  aria-label="Tùy chọn khác"
                  aria-expanded={showMoreMenu}
                  className="w-10 h-10 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center shrink-0"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                {showMoreMenu && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-white border border-slate-200 shadow-lg py-1.5 z-30">
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          setEditTitle(planner.tripTitle);
                          setEditArea(planner.area);
                          setEditDeparture(planner.departureDateIso);
                          setEditNumDays(planner.numDays);
                          setShowEditTripModal(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2"
                      >
                        <Pencil className="w-4 h-4 text-slate-500" />
                        <span>Sửa thông tin chuyến</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        void handleCopySummary();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2"
                    >
                      <Copy className="w-4 h-4 text-slate-500" />
                      <span>Sao chép tóm tắt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        handleExportPdf();
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2"
                    >
                      <FileDown className="w-4 h-4 text-slate-500" />
                      <span>Xuất bản in PDF</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {(copyStatus || pdfNotice) && (
            <p role="status" className="text-xs font-semibold text-emerald-700">
              {copyStatus || pdfNotice}
            </p>
          )}

          {/* 3 Clear Sequential Tabs */}
          <div
            role="tablist"
            aria-label="Các mục trong Trip Planner"
            className="grid grid-cols-3 items-center gap-1 p-1 bg-slate-100 rounded-xl"
          >
            {PLANNER_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveMainTab === tab.id;
              const countText =
                tab.id === 'itinerary'
                  ? `${planner.itinerary.length}`
                  : tab.id === 'expenses'
                    ? `${planner.expenses.length}`
                    : `${packedDone + tasksDone}/${planner.packingList.length + planner.tasks.length}`;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onChangeTab(tab.id)}
                  className={`min-h-[42px] px-2 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 hidden sm:block ${
                      active ? 'text-orange-600' : 'text-slate-400'
                    }`}
                  />
                  <span>
                    {tab.stepNum}. {tab.label}
                  </span>
                  <span className="font-mono text-[11px] opacity-65 tabular-nums hidden xs:inline">
                    {countText}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Member Change Proposals Inbox */}
      {planner.proposals.length > 0 && viewMode === 'setup' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Đề xuất từ thành viên ({pendingProposals.length} chờ duyệt)
          </h3>

          <div className="divide-y divide-slate-100">
            {planner.proposals.slice(0, 6).map((prop) => (
              <div
                key={prop.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span className="font-bold text-slate-900">{prop.authorNickname}</span>
                    <span>·</span>
                    <span>{TAB_LABELS[prop.targetSection]}</span>
                    <span>·</span>
                    <span
                      className={`font-semibold ${
                        prop.status === 'accepted'
                          ? 'text-emerald-700'
                          : prop.status === 'rejected'
                            ? 'text-rose-600'
                            : 'text-amber-700'
                      }`}
                    >
                      {prop.status === 'accepted'
                        ? 'Đã chấp nhận'
                        : prop.status === 'rejected'
                          ? 'Đã từ chối'
                          : 'Chờ duyệt'}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{prop.summary}</p>
                  {prop.details && <p className="text-xs text-slate-500">{prop.details}</p>}
                </div>

                {isHost && prop.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleResolveProposal(prop.id, 'accepted')}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Duyệt</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveProposal(prop.id, 'rejected')}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-700 text-xs font-semibold whitespace-nowrap"
                    >
                      Từ chối
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Body: Summary Result View OR 4 Planning Tabs */}
      {viewMode === 'summary' ? (
        <TripSummaryView
          room={room}
          planner={planner}
          isHost={isHost}
          onBackToEditor={(tab) => {
            if (tab) onChangeTab(tab);
            setViewMode('setup');
          }}
          onCopySummary={handleCopySummary}
          onExportPdf={handleExportPdf}
          onUpdatePlanner={onUpdatePlanner}
        />
      ) : (
        <>
          {effectiveMainTab === 'itinerary' && (
            <ItineraryTab
              room={room}
              planner={planner}
              currentMember={currentMember}
              canEdit={canEditItinerary}
              onUpdatePlanner={onUpdatePlanner}
            />
          )}

          {effectiveMainTab === 'expenses' && (
            <ExpensesTab
              room={room}
              planner={planner}
              currentMember={currentMember}
              canEditBudget={isHost}
              onUpdatePlanner={onUpdatePlanner}
            />
          )}

          {effectiveMainTab === 'packing' && (
            <div className="space-y-4">
              {/* Unified Prep Sub-Switcher: Packing List + Group Tasks */}
              <div className="flex items-center gap-2 bg-white rounded-2xl border border-slate-200 p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPrepSubTab('packing');
                    onChangeTab('packing');
                  }}
                  className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    prepSubTab === 'packing'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Backpack className="w-4 h-4 shrink-0" />
                  <span>Đồ cần mang</span>
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">
                    {packedDone}/{planner.packingList.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrepSubTab('tasks');
                    onChangeTab('tasks');
                  }}
                  className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    prepSubTab === 'tasks'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <ClipboardList className="w-4 h-4 shrink-0" />
                  <span>Phân công</span>
                  <span className="font-mono text-[11px] opacity-80 tabular-nums">
                    {tasksDone}/{planner.tasks.length}
                  </span>
                </button>
              </div>

              {prepSubTab === 'packing' ? (
                <PackingTab
                  room={room}
                  planner={planner}
                  currentMember={currentMember}
                  canEditStructure={isHost}
                  onUpdatePlanner={onUpdatePlanner}
                />
              ) : (
                <TasksTab
                  room={room}
                  planner={planner}
                  currentMember={currentMember}
                  isHost={isHost}
                  onUpdatePlanner={onUpdatePlanner}
                />
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL: Host Edit Trip Metadata */}
      {showEditTripModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowEditTripModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Thiết lập chuyến đi</h3>
              <button
                type="button"
                onClick={() => setShowEditTripModal(false)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTripMeta} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Tên chuyến đi</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Khu vực</label>
                <input
                  type="text"
                  required
                  value={editArea}
                  onChange={(e) => setEditArea(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Ngày khởi hành
                  </label>
                  <input
                    type="date"
                    required
                    value={editDeparture}
                    onChange={(e) => setEditDeparture(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Thời lượng</label>
                  <select
                    value={editNumDays}
                    onChange={(e) => setEditNumDays(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? '1 ngày' : `${n} ngày ${n - 1} đêm`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditTripModal(false)}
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

      {/* MODAL: Member Change Proposal */}
      {showProposalModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowProposalModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Đề xuất thay đổi</h3>
                <p className="text-xs text-slate-500">Gửi đề xuất để chủ phòng xem xét.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowProposalModal(false)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitProposal} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Mục liên quan</label>
                <select
                  value={proposalSection}
                  onChange={(e) => setProposalSection(e.target.value as PlannerTabId)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {(Object.keys(TAB_LABELS) as PlannerTabId[]).map((tabId) => (
                    <option key={tabId} value={tabId}>
                      {TAB_LABELS[tabId]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Tóm tắt đề xuất <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={proposalSummary}
                  onChange={(e) => setProposalSummary(e.target.value)}
                  placeholder="VD: Đổi quán cà phê chiều Ngày 2 sang 15:30..."
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Chi tiết (tùy chọn)
                </label>
                <textarea
                  rows={3}
                  value={proposalDetails}
                  onChange={(e) => setProposalDetails(e.target.value)}
                  placeholder="Lý do hoặc gợi ý thay thế..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowProposalModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
                >
                  Gửi đề xuất
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
