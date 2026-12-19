import { lazy, Suspense, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  Loader2,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import {
  ConfirmedPlan,
  GroupPreferenceVote,
  MemberRecord,
  PlaceOption,
  PlaceVoteValue,
  PlannerTabId,
  RealtimeRoomMember,
  RealtimeRoomVote,
  RoomData,
  RoomStepId,
  TripPlannerData,
} from '../types/room';
import {
  getEnabledSteps,
  getMemberCompletionCount,
  getStepLabel,
} from '../utils/calculations';
import { RealtimeGroupBar, RealtimeSyncStatus } from './RealtimeGroupBar';
import { PlaceSwipeStep } from './steps/PlaceSwipeStep';
import { PrivateBudgetStep } from './steps/PrivateBudgetStep';
import { ResultsDashboardStep } from './steps/ResultsDashboardStep';
import { TimeHeatmapStep } from './steps/TimeHeatmapStep';

const TripPlannerWorkspace = lazy(() =>
  import('./trip-planner/TripPlannerWorkspace').then((m) => ({
    default: m.TripPlannerWorkspace,
  }))
);

interface RoomWorkspaceProps {
  room: RoomData;
  currentMember: MemberRecord;
  activeStep: RoomStepId;
  activePlannerTab: PlannerTabId;
  realtimeMembers?: RealtimeRoomMember[];
  realtimeVotes?: RealtimeRoomVote[];
  realtimeSyncStatus?: RealtimeSyncStatus;
  realtimeSyncError?: string | null;
  memberInputsSyncStatus?: 'idle' | 'saving' | 'saved' | 'error';
  memberInputsSyncError?: string | null;
  onRetryMemberInputsSync?: () => void;
  onStartSwiping?: () => void;
  onKickMember?: (memberKey: string, memberName: string) => Promise<void> | void;
  onChangeStep: (step: RoomStepId) => void;
  onChangePlannerTab: (tab: PlannerTabId) => void;
  onToggleSlot: (slotKey: string) => void;
  onSetSlots: (slotKeys: string[]) => void;
  onSaveBudget: (amountVnd: number) => void;
  onVotePlace: (placeId: string, vote: PlaceVoteValue) => void;
  onClearPlaceVote: (placeId: string) => void;
  onSavePreferenceVote?: (vote: GroupPreferenceVote) => void;
  onLockGroupPreferences?: (params: {
    area: string;
    activities: string[];
    places: PlaceOption[];
  }) => void;
  onExpandRoomPlaces?: (extraPlaces: PlaceOption[]) => void;
  onToggleLock: () => void;
  onConfirmPlan: (plan: ConfirmedPlan) => void;
  onClearConfirmedPlan: () => void;
  onStartTripPlanner: () => void;
  onUpdateTripPlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
  onSwitchMember: (memberId: string) => void;
  onResetDemo?: () => void;
  onRequireAuth?: () => void;
  onOpenFeedback?: () => void;
}

export function RoomWorkspace({
  room,
  currentMember,
  activeStep,
  activePlannerTab,
  realtimeMembers = [],
  realtimeVotes = [],
  realtimeSyncStatus = 'connecting',
  realtimeSyncError = null,
  memberInputsSyncStatus = 'idle',
  memberInputsSyncError = null,
  onRetryMemberInputsSync,
  onStartSwiping,
  onKickMember,
  onChangeStep,
  onChangePlannerTab,
  onToggleSlot,
  onSetSlots,
  onSaveBudget,
  onVotePlace,
  onClearPlaceVote,
  onSavePreferenceVote,
  onLockGroupPreferences,
  onExpandRoomPlaces,
  onToggleLock,
  onConfirmPlan,
  onClearConfirmedPlan,
  onStartTripPlanner,
  onUpdateTripPlanner,
  onSwitchMember,
  onResetDemo,
  onRequireAuth,
  onOpenFeedback,
}: RoomWorkspaceProps) {
  const enabledStepIds = getEnabledSteps(room);

  const stepConfigMap: Record<
    RoomStepId,
    { label: string; shortLabel: string; done: boolean; icon: typeof CalendarDays }
  > = {
    time: {
      label: 'Thời gian',
      shortLabel: 'Giờ rảnh',
      done: currentMember.availableSlots.length > 0,
      icon: CalendarDays,
    },
    budget: {
      label: 'Ngân sách của bạn',
      shortLabel: 'Ngân sách',
      done: currentMember.privateBudgetVnd !== null && currentMember.privateBudgetVnd > 0,
      icon: ShieldCheck,
    },
    places: {
      label:
        room.selectionMode === 'group_vote' && room.preferenceVotingStatus !== 'locked'
          ? 'Vote khu & món'
          : 'Địa điểm',
      shortLabel:
        room.selectionMode === 'group_vote' && room.preferenceVotingStatus !== 'locked'
          ? 'Vote khu'
          : 'Địa điểm',
      done:
        !(room.selectionMode === 'group_vote' && room.preferenceVotingStatus !== 'locked') &&
        room.places.length > 0 &&
        Object.keys(currentMember.placeVotes).length >= room.places.length,
      icon: MapPin,
    },
    results: {
      label: 'Kết quả',
      shortLabel: 'Kết quả',
      done: Boolean(room.confirmedPlan),
      icon: BarChart3,
    },
    planner: {
      label: 'Lập lịch trình',
      shortLabel: 'Lịch trình',
      done: Boolean(room.tripPlanner?.isFinalized),
      icon: MapIcon,
    },
  };

  const steps = enabledStepIds.map((id) => ({ id, ...stepConfigMap[id] }));

  // Ensure activeStep is always a valid enabled step
  const effectiveStep: RoomStepId = enabledStepIds.includes(activeStep)
    ? activeStep
    : enabledStepIds[0];

  // Reset scroll to top cleanly whenever switching step or room
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [room.code, effectiveStep]);

  const currentIdx = enabledStepIds.indexOf(effectiveStep);
  const stepNumber = currentIdx + 1;
  const prevStepId = currentIdx > 0 ? enabledStepIds[currentIdx - 1] : null;
  const nextStepId =
    currentIdx >= 0 && currentIdx < enabledStepIds.length - 1
      ? enabledStepIds[currentIdx + 1]
      : null;

  const { completedMembers, totalMembers } = getMemberCompletionCount(room);
  const groupCompletionPct =
    totalMembers > 0 ? Math.round((completedMembers / totalMembers) * 100) : 0;
  const hostMember = room.members.find((m) => m.isHost);

  const navigateToStep = (targetStep: RoomStepId) => {
    if (targetStep === 'planner' && !room.tripPlanner) {
      onStartTripPlanner();
    } else {
      onChangeStep(targetStep);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-3 sm:pt-4 pb-28 sm:pb-14">
      {!room.isDemo && (
        <RealtimeGroupBar
          room={room}
          currentMember={currentMember}
          realtimeMembers={realtimeMembers}
          realtimeVotes={realtimeVotes}
          syncStatus={realtimeSyncStatus}
          syncError={realtimeSyncError}
          onStartSwiping={onStartSwiping}
          onKickMember={onKickMember}
        />
      )}

      {/* Sticky Top Command & Progress Bar (Compact 1-row timeline on mobile; Top-Left Back/Next + Timeline on desktop) */}
      <div className="sticky top-[60px] sm:top-[62px] z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-sm p-2.5 sm:p-4 mb-4 sm:mb-6 space-y-2.5 sm:space-y-3.5">
        {/* Desktop Row 1: Top-Left Back/Next Controls + Right Group Progress Bar & Identity */}
        <div className="hidden sm:flex flex-wrap items-center justify-between gap-2.5">
          {/* Top-Left Step Navigation Controls (Always within reach without scrolling down) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!prevStepId}
              onClick={() => prevStepId && navigateToStep(prevStepId)}
              aria-label={prevStepId ? `Quay lại ${getStepLabel(prevStepId)}` : 'Đang ở bước đầu tiên'}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Quay lại</span>
            </button>

            {nextStepId && (
              <button
                type="button"
                onClick={() => navigateToStep(nextStepId)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] shadow-xs transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-1"
              >
                <span>Tiếp: {stepConfigMap[nextStepId].shortLabel}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>

          {/* Right: Friendly Group Progress Bar + Current Member Identity */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            {/* Group Completion Progress Pill */}
            <div
              title={`Cả nhóm đã hoàn thành ${completedMembers}/${totalMembers} người`}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80"
            >
              <div className="w-16 h-2 rounded-full bg-slate-200 overflow-hidden shrink-0">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    groupCompletionPct === 100 ? 'bg-emerald-500' : 'bg-orange-500'
                  }`}
                  style={{ width: `${Math.max(groupCompletionPct, completedMembers > 0 ? 12 : 0)}%` }}
                />
              </div>
              <span className="font-mono font-bold text-slate-800 tabular-nums whitespace-nowrap">
                {completedMembers}/{totalMembers} xong
              </span>
            </div>

            {room.isDemo ? (
              <div className="inline-flex items-center gap-1.5">
                <UserCircle2 className="w-4 h-4 text-slate-500 shrink-0" />
                <label htmlFor="member-switcher" className="sr-only">
                  Chuyển thành viên thử nghiệm
                </label>
                <select
                  id="member-switcher"
                  value={currentMember.id}
                  onChange={(e) => onSwitchMember(e.target.value)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  {room.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nickname}
                      {m.isHost ? ' (Tạo phòng)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="hidden md:inline-flex items-center gap-1.5">
                {currentMember.photoURL ? (
                  <img
                    src={currentMember.photoURL}
                    alt={currentMember.nickname}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <UserCircle2 className="w-4 h-4 text-orange-600 shrink-0" />
                )}
                <span className="font-semibold text-slate-900 max-w-[120px] truncate">
                  {currentMember.nickname}
                </span>
              </div>
            )}

            {room.isDemo && onResetDemo && (
              <button
                type="button"
                onClick={onResetDemo}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Demo Switcher Row (only visible in Demo mode on mobile) */}
        {room.isDemo && (
          <div className="flex sm:hidden items-center justify-between gap-2 pb-2 border-b border-slate-100 text-xs">
            <div className="inline-flex items-center gap-1.5 min-w-0">
              <UserCircle2 className="w-4 h-4 text-slate-500 shrink-0" />
              <select
                aria-label="Chuyển thành viên thử nghiệm"
                value={currentMember.id}
                onChange={(e) => onSwitchMember(e.target.value)}
                className="min-h-[32px] px-2 py-0.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900 text-xs"
              >
                {room.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nickname}
                    {m.isHost ? ' (Host)' : ''}
                  </option>
                ))}
              </select>
            </div>
            {onResetDemo && (
              <button
                type="button"
                onClick={onResetDemo}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>
        )}

        {/* Connected Visual Timeline Stepper */}
        <nav
          aria-label="Các bước chốt kèo"
          className="sm:pt-2.5 sm:border-t sm:border-slate-100 flex items-center justify-between gap-1 sm:gap-2 overflow-x-auto no-scrollbar"
        >
          {steps.map((step, index) => {
            const Icon = step.icon;
            const isCurrent = effectiveStep === step.id;
            const isPastOrDone = step.done && !isCurrent;
            const isLast = index === steps.length - 1;
            const connectorFilled = step.done || index < currentIdx;

            return (
              <div key={step.id} className={`flex items-center ${isLast ? 'shrink-0' : 'flex-1 min-w-0'}`}>
                <button
                  type="button"
                  onClick={() => navigateToStep(step.id)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`group px-2 sm:px-3 py-1.5 rounded-xl inline-flex items-center gap-2 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    isCurrent
                      ? 'bg-orange-50 text-orange-950 ring-1 ring-orange-200'
                      : isPastOrDone
                        ? 'text-emerald-900 hover:bg-emerald-50/70'
                        : 'text-slate-600 hover:bg-slate-100/80'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-xs font-bold transition-all ${
                      isCurrent
                        ? 'bg-orange-600 text-white shadow-xs ring-4 ring-orange-100'
                        : isPastOrDone
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200'
                    }`}
                  >
                    {isPastOrDone ? (
                      <Check className="w-3.5 h-3.5" strokeWidth={2.75} />
                    ) : (
                      <Icon className="w-3.5 h-3.5" />
                    )}
                  </span>

                  <span className="flex flex-col text-left leading-tight">
                    <span className="text-[10px] font-mono uppercase tracking-wide text-slate-400 hidden lg:block">
                      Bước {index + 1}
                    </span>
                    <span
                      className={`text-xs sm:text-[13px] ${
                        isCurrent ? 'font-extrabold text-slate-900' : 'font-semibold'
                      }`}
                    >
                      <span className="sm:hidden">{step.shortLabel}</span>
                      <span className="hidden sm:inline">{step.label}</span>
                    </span>
                  </span>
                </button>

                {!isLast && (
                  <div
                    aria-hidden="true"
                    className="flex-1 h-1 mx-1 sm:mx-2 rounded-full bg-slate-100 overflow-hidden min-w-[12px]"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        connectorFilled
                          ? 'w-full bg-emerald-500'
                          : isCurrent
                            ? 'w-1/2 bg-orange-400'
                            : 'w-0 bg-slate-200'
                      }`}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Active Step Content */}
      <main>
        {effectiveStep === 'time' && room.features.time && nextStepId && (
          <TimeHeatmapStep
            room={room}
            currentMember={currentMember}
            stepNumber={stepNumber}
            nextStepLabel={getStepLabel(nextStepId)}
            syncStatus={room.isDemo ? 'idle' : memberInputsSyncStatus}
            syncError={room.isDemo ? null : memberInputsSyncError}
            onRetrySync={onRetryMemberInputsSync}
            onToggleSlot={onToggleSlot}
            onSetSlots={onSetSlots}
            onNextStep={() => onChangeStep(nextStepId)}
          />
        )}

        {effectiveStep === 'budget' && room.features.budget && nextStepId && (
          <PrivateBudgetStep
            room={room}
            currentMember={currentMember}
            stepNumber={stepNumber}
            prevStepLabel={prevStepId ? getStepLabel(prevStepId) : undefined}
            nextStepLabel={getStepLabel(nextStepId)}
            onSaveBudget={onSaveBudget}
            onPrevStep={prevStepId ? () => onChangeStep(prevStepId) : undefined}
            onNextStep={() => onChangeStep(nextStepId)}
          />
        )}

        {effectiveStep === 'places' && room.features.places && (
          <PlaceSwipeStep
            room={room}
            currentMember={currentMember}
            stepNumber={stepNumber}
            prevStepLabel={prevStepId ? getStepLabel(prevStepId) : undefined}
            realtimeMembers={realtimeMembers}
            realtimeVotes={realtimeVotes}
            onVotePlace={onVotePlace}
            onClearPlaceVote={onClearPlaceVote}
            onSavePreferenceVote={onSavePreferenceVote}
            onLockGroupPreferences={onLockGroupPreferences}
            onExpandRoomPlaces={onExpandRoomPlaces}
            onPrevStep={prevStepId ? () => onChangeStep(prevStepId) : undefined}
            onNextStep={() => onChangeStep('results')}
            onRequireAuth={onRequireAuth}
          />
        )}

        {effectiveStep === 'results' && (
          <ResultsDashboardStep
            room={room}
            currentMember={currentMember}
            stepNumber={stepNumber}
            realtimeMembers={realtimeMembers}
            realtimeVotes={realtimeVotes}
            onJumpToStep={onChangeStep}
            onToggleLock={onToggleLock}
            onConfirmPlan={onConfirmPlan}
            onClearConfirmedPlan={onClearConfirmedPlan}
            onStartTripPlanner={room.enableTripPlanner ? onStartTripPlanner : undefined}
            onSwitchToHost={
              room.isDemo && hostMember && hostMember.id !== currentMember.id
                ? () => onSwitchMember(hostMember.id)
                : undefined
            }
            onOpenFeedback={onOpenFeedback}
          />
        )}

        {effectiveStep === 'planner' && room.enableTripPlanner && room.tripPlanner && (
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-600">
                <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
                <span>Đang tải Lịch trình...</span>
              </div>
            }
          >
            <TripPlannerWorkspace
              room={room}
              planner={room.tripPlanner}
              currentMember={currentMember}
              activeTab={activePlannerTab}
              onChangeTab={onChangePlannerTab}
              onUpdatePlanner={onUpdateTripPlanner}
            />
          </Suspense>
        )}
      </main>

      {/* Fixed Native-Style Mobile Bottom App Bar (Thumb-zone Back / Next + Safe-Area iOS) */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3.5 pt-2.5 pb-safe shadow-[0_-6px_24px_rgba(15,23,42,0.08)]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={!prevStepId}
            onClick={() => prevStepId && navigateToStep(prevStepId)}
            aria-label={prevStepId ? `Quay lại ${getStepLabel(prevStepId)}` : 'Đang ở bước đầu tiên'}
            className="min-h-[46px] px-4 py-2 rounded-2xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Quay lại</span>
          </button>

          {nextStepId ? (
            <button
              type="button"
              onClick={() => navigateToStep(nextStepId)}
              className="flex-1 min-h-[46px] px-4 py-2 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] shadow-sm transition-all whitespace-nowrap"
            >
              <span className="truncate">Tiếp: {stepConfigMap[nextStepId].shortLabel}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          ) : (
            <div className="flex-1 min-h-[46px] px-3 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center justify-center gap-1.5">
              <Check className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {completedMembers}/{totalMembers} người đã xong
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
