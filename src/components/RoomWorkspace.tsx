import {
  BarChart3,
  CalendarDays,
  Check,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import {
  ConfirmedPlan,
  MemberRecord,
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
import { TripPlannerWorkspace } from './trip-planner/TripPlannerWorkspace';

interface RoomWorkspaceProps {
  room: RoomData;
  currentMember: MemberRecord;
  activeStep: RoomStepId;
  activePlannerTab: PlannerTabId;
  realtimeMembers?: RealtimeRoomMember[];
  realtimeVotes?: RealtimeRoomVote[];
  realtimeSyncStatus?: RealtimeSyncStatus;
  realtimeSyncError?: string | null;
  onStartSwiping?: () => void;
  onKickMember?: (memberKey: string, memberName: string) => Promise<void> | void;
  onChangeStep: (step: RoomStepId) => void;
  onChangePlannerTab: (tab: PlannerTabId) => void;
  onToggleSlot: (slotKey: string) => void;
  onSetSlots: (slotKeys: string[]) => void;
  onSaveBudget: (amountVnd: number) => void;
  onVotePlace: (placeId: string, vote: PlaceVoteValue) => void;
  onClearPlaceVote: (placeId: string) => void;
  onToggleLock: () => void;
  onConfirmPlan: (plan: ConfirmedPlan) => void;
  onClearConfirmedPlan: () => void;
  onStartTripPlanner: () => void;
  onUpdateTripPlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
  onSwitchMember: (memberId: string) => void;
  onResetDemo?: () => void;
  onRequireAuth?: () => void;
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
  onStartSwiping,
  onKickMember,
  onChangeStep,
  onChangePlannerTab,
  onToggleSlot,
  onSetSlots,
  onSaveBudget,
  onVotePlace,
  onClearPlaceVote,
  onToggleLock,
  onConfirmPlan,
  onClearConfirmedPlan,
  onStartTripPlanner,
  onUpdateTripPlanner,
  onSwitchMember,
  onResetDemo,
  onRequireAuth,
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
      label: 'Ngân sách',
      shortLabel: 'Ngân sách',
      done: currentMember.privateBudgetVnd !== null && currentMember.privateBudgetVnd > 0,
      icon: ShieldCheck,
    },
    places: {
      label: 'Địa điểm',
      shortLabel: 'Địa điểm',
      done:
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

  const currentIdx = enabledStepIds.indexOf(effectiveStep);
  const stepNumber = currentIdx + 1;
  const prevStepId = currentIdx > 0 ? enabledStepIds[currentIdx - 1] : null;
  const nextStepId =
    currentIdx >= 0 && currentIdx < enabledStepIds.length - 1
      ? enabledStepIds[currentIdx + 1]
      : null;

  const mobileGridClass =
    steps.length === 2
      ? 'grid-cols-2'
      : steps.length === 3
        ? 'grid-cols-3'
        : 'grid-cols-2 sm:grid-cols-4';

  const { completedMembers, totalMembers } = getMemberCompletionCount(room);
  const hostMember = room.members.find((m) => m.isHost);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-14">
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

      {/* Adaptive Stepper + Member Identity Strip */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 mb-6 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Interactive Stepper Buttons (Only enabled modules + Results) */}
          <nav
            aria-label="Các bước chốt kèo"
            className={`grid ${mobileGridClass} sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2`}
          >
            {steps.map((step, index) => {
              const Icon = step.icon;
              const isCurrent = effectiveStep === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => {
                    if (step.id === 'planner' && !room.tripPlanner) {
                      onStartTripPlanner();
                    } else {
                      onChangeStep(step.id);
                    }
                  }}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center sm:justify-start gap-2 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    isCurrent
                      ? 'bg-orange-600 text-white shadow-xs'
                      : step.done
                        ? 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] hidden sm:inline ${
                      isCurrent ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {index + 1}.
                  </span>
                  {step.done && !isCurrent ? (
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <Icon className="w-4 h-4 shrink-0" />
                  )}
                  <span className="sm:hidden">{step.shortLabel}</span>
                  <span className="hidden sm:inline">{step.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Current Member Identity (Prototype Switcher ONLY in Demo Room) */}
          <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 text-xs text-slate-600">
            {room.isDemo ? (
              <div className="inline-flex items-center gap-1.5">
                <UserCircle2 className="w-4 h-4 text-slate-500 shrink-0" />
                <span>Đang nhập với tên:</span>
                <label htmlFor="member-switcher" className="sr-only">
                  Chuyển thành viên thử nghiệm
                </label>
                <select
                  id="member-switcher"
                  value={currentMember.id}
                  onChange={(e) => onSwitchMember(e.target.value)}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white font-semibold text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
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
              <div className="inline-flex items-center gap-2">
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
                <span className="font-semibold text-slate-900">
                  {currentMember.nickname}
                  {currentMember.isHost ? ' (Chủ phòng)' : ''}
                </span>
              </div>
            )}

            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {completedMembers}/{totalMembers} xong
            </span>

            {room.isDemo && onResetDemo && (
              <button
                type="button"
                onClick={onResetDemo}
                className="min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đặt lại mẫu</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Active Step Content */}
      <main>
        {effectiveStep === 'time' && room.features.time && nextStepId && (
          <TimeHeatmapStep
            room={room}
            currentMember={currentMember}
            stepNumber={stepNumber}
            nextStepLabel={getStepLabel(nextStepId)}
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
          />
        )}

        {effectiveStep === 'planner' && room.enableTripPlanner && room.tripPlanner && (
          <TripPlannerWorkspace
            room={room}
            planner={room.tripPlanner}
            currentMember={currentMember}
            activeTab={activePlannerTab}
            onChangeTab={onChangePlannerTab}
            onUpdatePlanner={onUpdateTripPlanner}
          />
        )}
      </main>
    </div>
  );
}
