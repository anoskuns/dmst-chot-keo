export type ActivityType = 'Ăn uống' | 'Cà phê' | 'Vui chơi' | 'Dã ngoại/khác';

export type TimePeriodId = 'sang' | 'trua' | 'chieu' | 'toi';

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

export interface PlaceOption {
  id: string;
  name: string;
  category: ActivityType;
  area: string;
  priceMin: number;
  priceMax: number;
  description: string;
  highlight: string;
  tags: string[];
  googleMapsUrl: string;
  videoReview: PlaceVideoReview;
  imageUrl: string;
  fallbackTone: 'orange' | 'emerald' | 'sky' | 'amber' | 'rose' | 'indigo';
}

export interface MemberRecord {
  id: string;
  userId?: string;
  nickname: string;
  isHost: boolean;
  isDemoSample?: boolean;
  joinedAt: string;
  /** Selected slot keys formatted as `${dateIso}_${periodId}` */
  availableSlots: string[];
  hasSubmittedTime: boolean;
  /** Private max budget in VND. NEVER render paired with nickname in UI. */
  privateBudgetVnd: number | null;
  /** Map of placeId -> 'like' | 'skip'. Unvoted places are omitted. */
  placeVotes: Record<string, PlaceVoteValue>;
}

export interface ConfirmedPlan {
  slotKey: string | null;
  slotLabel: string | null;
  placeId: string | null;
  placeName: string | null;
  budgetSummary: string | null;
  confirmedAt: string;
  confirmedBy: string;
}

export interface RoomData {
  code: string;
  ownerId?: string;
  title: string;
  area: string;
  /** Primary activity kept for backwards compatibility with saved session data */
  activity: ActivityType;
  /** One or more selected activities used to match recommended venues */
  activities: ActivityType[];
  /** Synced with features.time for backwards compatibility */
  enableTimeStep: boolean;
  /** Toggled room modules; at least one must remain enabled */
  features: RoomFeatures;
  days: RoomDay[];
  places: PlaceOption[];
  members: MemberRecord[];
  isLocked: boolean;
  isDemo: boolean;
  status: 'active' | 'expired';
  confirmedPlan: ConfirmedPlan | null;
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

export type RoomStepId = 'time' | 'budget' | 'places' | 'results';
export type ProfileTabId = 'trips' | 'favorites' | 'settings';

export type AppView =
  | { kind: 'home' }
  | { kind: 'solo' }
  | { kind: 'create' }
  | { kind: 'join'; prefillCode?: string; errorReason?: string }
  | { kind: 'room'; roomCode: string; step: RoomStepId }
  | { kind: 'profile'; tab?: ProfileTabId };
