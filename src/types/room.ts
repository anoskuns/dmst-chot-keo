export type ActivityType = string;

export const DEFAULT_ACTIVITIES: ActivityType[] = [
  'Ăn uống',
  'Cà phê',
  'Vui chơi',
  'Dã ngoại/khác',
];

export type TimePeriodId = 'sang' | 'trua' | 'chieu' | 'toi' | 'allday' | (string & {});

export type AppMode = 'group' | 'solo';

export type SwipeCardStyle = 'static' | 'video';

export interface TimePeriod {
  id: TimePeriodId;
  label: string;
  range: string;
}

export interface RoomDay {
  dateIso: string; // YYYY-MM-DD
  shortWeekday: string; // T6, T7, CN...
  shortDate: string; // 04/12
  fullLabel: string; // Thứ 6, 04/12
}

export interface RoomFeatures {
  time: boolean;
  budget: boolean;
  places: boolean;
}

export type PlaceVoteValue = 'like' | 'skip';

export interface PlaceVideoReview {
  creatorHandle: string;
  durationSec: number;
  viewsLabel: string;
  hookTitle: string;
  captions: string[];
}

export interface PlaceRealVideo {
  id: string;
  title: string;
  sourceType: 'tiktok' | 'uploaded';
  sourceUrl: string;
  embedUrl: string;
  thumbnailUrl: string;
  aspectRatio: 'landscape' | 'portrait' | 'square';
  description: string;
}

export interface PlaceOption {
  id: string;
  /** Original UUID from public.places when loaded from Supabase (used for place_analytics) */
  supabasePlaceId?: string;
  name: string;
  category: ActivityType;
  /** Exact category names assigned in Supabase Admin CMS (supports multi-category matching) */
  categoryNames?: string[];
  /** Exact category slugs (parent + sub-categories) from Supabase Admin CMS */
  categorySlugs?: string[];
  area: string;
  /** Area slug from Supabase areas table */
  areaSlug?: string;
  priceMin: number;
  priceMax: number;
  priceRange?: string;
  capacityNote?: string;
  isFeatured?: boolean;
  searchKeywords?: string;
  /** Marked true when user explicitly opted in to expand beyond strict filter */
  isExpandedFallback?: boolean;
  description: string;
  highlight: string;
  tags: string[];
  googleMapsUrl: string;
  videoReview: PlaceVideoReview;
  /** Real published videos managed in Admin Dashboard */
  realVideos?: PlaceRealVideo[];
  /** Multiple uploaded photos managed in Admin Dashboard */
  galleryImages?: string[];
  imageUrl: string;
  fallbackTone: 'orange' | 'emerald' | 'sky' | 'amber' | 'rose' | 'indigo';
}

export type SelectionMode = 'preset' | 'group_vote';

export interface GroupPreferenceVote {
  areas: string[];
  categories: string[];
  updatedAt: number;
}

export interface MemberRecord {
  id: string;
  userId?: string;
  nickname: string;
  photoURL?: string;
  isOnline?: boolean;
  isHost: boolean;
  isDemoSample?: boolean;
  joinedAt: string;
  /** Selected slot keys formatted as `${dateIso}_${periodId}` */
  availableSlots: string[];
  hasSubmittedTime: boolean;
  /** Private max budget in VND. NEVER render paired with nickname in UI. */
  privateBudgetVnd: number | null;
  /** Optional group preference vote (areas + categories/sub-categories) when room is in group_vote mode */
  preferenceVote?: GroupPreferenceVote | null;
  /** Map of placeId -> 'like' | 'skip'. Unvoted places are omitted. */
  placeVotes: Record<string, PlaceVoteValue>;
}

export type RoomPhase = 'waiting' | 'swiping' | 'completed';

export type RoomPriceTier =
  | 'all'
  | 'under_50k'
  | '50k_150k'
  | '150k_300k'
  | '300k_500k'
  | 'over_500k'
  | 'custom'
  | 'budget'
  | 'mid'
  | 'premium';

export interface RoomFilters {
  area: string;
  categories: ActivityType[];
  tags?: string[];
  priceTier?: RoomPriceTier;
  maxPriceVnd?: number | null;
}

export interface RealtimeRoomMember {
  uid: string;
  roomCode: string;
  displayName: string;
  photoURL: string;
  isOnline: boolean;
  swipedCount: number;
  availableSlots?: string[];
  hasSubmittedTime?: boolean;
  privateBudgetVnd?: number | null;
  preferenceVote?: GroupPreferenceVote | null;
  joinedAtMs: number;
  updatedAtMs: number;
}

export interface RealtimeRoomVote {
  id: string;
  roomCode: string;
  placeId: string;
  uid: string;
  displayName: string;
  photoURL: string;
  vote: PlaceVoteValue;
  updatedAtMs: number;
}

export interface RealtimeRoomMessage {
  id: string;
  roomCode: string;
  uid: string;
  displayName: string;
  photoURL: string;
  text: string;
  createdAtMs: number;
}

export interface UserRoomHistoryEntry {
  uid: string;
  roomCode: string;
  title: string;
  area: string;
  role: 'host' | 'member';
  roomPhase: RoomPhase;
  matchedPlaceName: string;
  matchedPlaceMapsUrl: string;
  memberCount: number;
  joinedAtMs: number;
  updatedAtMs: number;
}

export interface ConfirmedPlaceChoice {
  id: string;
  name: string;
  area?: string;
  googleMapsUrl?: string;
}

export interface ConfirmedSlotChoice {
  slotKey: string;
  label: string;
}

export interface ConfirmedPlan {
  slotKey: string | null;
  slotLabel: string | null;
  placeId: string | null;
  placeName: string | null;
  /** 1 to 2 locked venue choices (host actively picks 1 or 2) */
  selectedPlaces?: ConfirmedPlaceChoice[];
  /** 1 to 2 locked time slots (used when time is enabled) */
  selectedSlots?: ConfirmedSlotChoice[];
  budgetSummary: string | null;
  confirmedAt: string;
  confirmedBy: string;
}

/* ==================== TRIP PLANNER TYPES ==================== */

export type PlannerTabId = 'itinerary' | 'packing' | 'expenses' | 'tasks';
export type DaySessionId = 'sang' | 'trua' | 'chieu' | 'toi';
export type PackingCategoryId = 'personal' | 'devices' | 'shared' | 'specialized';
export type ExpenseCategoryId =
  | 'transport'
  | 'lodging'
  | 'food'
  | 'tickets'
  | 'shopping'
  | 'other';

export interface PlannerPlaceEntry {
  id: string;
  source: 'voted' | 'manual';
  sourcePlaceId?: string;
  name: string;
  category: ActivityType;
  address: string;
  priceMin: number;
  priceMax: number;
  likesCount: number;
  googleMapsUrl: string;
  imageUrl: string;
  /** Host explicitly marks whether this place enters the trip (likes only rank priority) */
  selectedForTrip: boolean;
}

export interface ItineraryItem {
  id: string;
  dayIndex: number; // 0-based (Ngày 1 = 0)
  session: DaySessionId;
  order: number;
  title: string;
  placeEntryId?: string;
  isCustomActivity: boolean;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMin: number;
  address: string;
  note: string;
  assigneeName: string;
  googleMapsUrl: string;
}

export interface PackingItem {
  id: string;
  name: string;
  category: PackingCategoryId;
  quantity: number;
  checked: boolean;
  assigneeName: string;
  isSuggested?: boolean;
}

export interface TripExpenseItem {
  id: string;
  title: string;
  category: ExpenseCategoryId;
  estimatedVnd: number;
  actualVnd: number;
  paidBy: string;
  note: string;
}

export interface TripTaskItem {
  id: string;
  title: string;
  assigneeName: string;
  dueDate: string;
  completed: boolean;
  note: string;
}

export interface PlannerProposal {
  id: string;
  authorMemberId: string;
  authorNickname: string;
  targetSection: PlannerTabId;
  summary: string;
  details: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  resolvedBy?: string;
}

export interface TripPlannerData {
  initializedAt: string;
  tripTitle: string;
  area: string;
  departureDateIso: string; // YYYY-MM-DD
  numDays: number;
  /** Inherited shared group ceiling per person (NEVER individual private budgets) */
  inheritedPerPersonBudgetVnd: number | null;
  inheritedBudgetLabel: string | null;
  /** Aggregated sum of submitted member budgets (floored to 50k; never exposes individual values) */
  inheritedGroupTotalVnd?: number | null;
  inheritedBudgetSubmittedCount?: number | null;
  isFinalized: boolean;
  finalizedAt?: string;
  finalizedBy?: string;
  placePool: PlannerPlaceEntry[];
  itinerary: ItineraryItem[];
  packingList: PackingItem[];
  expenses: TripExpenseItem[];
  tasks: TripTaskItem[];
  proposals: PlannerProposal[];
  updatedAt: string;
}

export interface RoomData {
  code: string;
  roomCode?: string;
  ownerId?: string;
  hostId?: string;
  title: string;
  area: string;
  filters?: RoomFilters;
  /** Fixed list of place IDs frozen at room creation (Supabase UUIDs or fallback IDs) */
  placeIds?: string[];
  /** Realtime group session lifecycle phase */
  roomPhase?: RoomPhase;
  /** Primary activity kept for backwards compatibility with saved session data */
  activity: ActivityType;
  /** One or more selected activities used to match recommended venues */
  activities: ActivityType[];
  /** Preset (host chose upfront) vs Group Vote (whole group votes on area & sub-category first) */
  selectionMode?: SelectionMode;
  /** Status of the Group Preference Vote step before unlocking/filtering the swipe deck */
  preferenceVotingStatus?: 'open' | 'locked';
  /** Synced with features.time for backwards compatibility */
  enableTimeStep: boolean;
  /** Optional multi-day Trip Planner mode configured at room creation */
  enableTripPlanner?: boolean;
  /** Toggled room modules; at least one must remain enabled */
  features: RoomFeatures;
  days: RoomDay[];
  /** Whether the room votes on specific intra-day time slots (true) or whole days only (false). Undefined defaults to true (legacy 4 periods). */
  useTimeSlots?: boolean;
  /** Custom or subset intra-day time periods configured by host at room creation. */
  timeSlots?: TimePeriod[];
  places: PlaceOption[];
  members: MemberRecord[];
  isLocked: boolean;
  isDemo: boolean;
  status: 'active' | 'expired';
  confirmedPlan: ConfirmedPlan | null;
  /** Initialized once host confirms the hangout plan when enableTripPlanner is true */
  tripPlanner?: TripPlannerData | null;
  createdAt: string;
}

export type TripRole = 'creator' | 'participant';
export type TripStatus = 'upcoming' | 'completed' | 'cancelled';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  bio: string;
  authProvider: 'google' | 'password';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserTrip {
  id: string;
  uid: string;
  roomCode: string;
  title: string;
  area: string;
  coverImage: string;
  activities: string[];
  eventDate: string;
  memberNames: string[];
  role: TripRole;
  status: TripStatus;
  confirmedSlotLabel: string;
  confirmedPlaceName: string;
  confirmedBudgetSummary: string;
  hasTripPlanner?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserFavorite {
  id: string;
  uid: string;
  itemType: 'room' | 'place';
  itemId: string;
  title: string;
  subtitle: string;
  area: string;
  imageUrl: string;
  googleMapsUrl: string;
  roomCode: string;
  createdAtMs: number;
}

export type RoomStepId = 'time' | 'budget' | 'places' | 'results' | 'planner';
export type ProfileTabId = 'trips' | 'favorites' | 'settings';

export type AppView =
  | { kind: 'home' }
  | { kind: 'solo' }
  | { kind: 'create' }
  | { kind: 'join'; prefillCode?: string; errorReason?: string }
  | { kind: 'room'; roomCode: string; step: RoomStepId; plannerTab?: PlannerTabId }
  | { kind: 'profile'; tab?: ProfileTabId };
