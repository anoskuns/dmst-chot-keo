import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  MapPin,
  PlayCircle,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AREA_PRESETS, buildPlacesForSolo } from '../data/demoData';
import {
  fetchPublicCatalog,
  PublicCatalogData,
  selectCatalogPlacesForSolo,
  trackPlaceAnalyticsEvent,
} from '../services/publicCatalogService';
import {
  ActivityType,
  PlaceOption,
  PlaceVoteValue,
  SwipeCardStyle,
} from '../types/room';
import {
  copyToClipboard,
  formatPriceRange,
  formatVnd,
  parseVndInput,
} from '../utils/calculations';
import {
  BudgetSliderInput,
  MAX_BUDGET_VND,
  MIN_BUDGET_VND,
} from './BudgetSliderInput';
import { ModeSwitcher } from './ModeSwitcher';
import { PlaceImage } from './PlaceImage';
import { PlaceSwipeCard } from './PlaceSwipeCard';

interface SoloViewProps {
  onSwitchToGroup: () => void;
  onRequireAuth?: () => void;
}

const ACTIVITIES: ActivityType[] = ['Ăn uống', 'Cà phê', 'Vui chơi', 'Dã ngoại/khác'];

const QUICK_TAGS: Array<{ label: string; text: string; activities: ActivityType[] }> = [
  { label: 'Cà phê chill', text: 'Cà phê sân vườn yên tĩnh', activities: ['Cà phê'] },
  { label: 'Ăn ốc / lẩu', text: 'Ốc bơ tỏi hoặc lẩu bò', activities: ['Ăn uống'] },
  { label: 'Rooftop', text: 'Rooftop ngắm hoàng hôn acoustic', activities: ['Cà phê', 'Vui chơi'] },
  { label: 'Vui chơi', text: 'Boardgame hoặc workshop vẽ', activities: ['Vui chơi'] },
];

export function SoloView({ onSwitchToGroup, onRequireAuth }: SoloViewProps) {
  const { user, isFavorited, toggleFavorite } = useAuth();
  const [stage, setStage] = useState<'input' | 'swipe'>('input');
  const [desire, setDesire] = useState('');
  const [area, setArea] = useState('Gần KTX Khu A');
  const [activities, setActivities] = useState<ActivityType[]>(['Ăn uống', 'Cà phê']);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [budgetVnd, setBudgetVnd] = useState<number>(250_000);
  const [rawBudgetInput, setRawBudgetInput] = useState<string>('250.000');
  const [budgetError, setBudgetError] = useState('');

  const [recommendedPlaces, setRecommendedPlaces] = useState<PlaceOption[]>([]);
  const [likedPlaces, setLikedPlaces] = useState<PlaceOption[]>([]);
  const [votes, setVotes] = useState<Record<string, PlaceVoteValue>>({});
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const [exitDirection, setExitDirection] = useState<PlaceVoteValue | null>(null);
  const [cardStyle, setCardStyle] = useState<SwipeCardStyle>('static');
  const [activeCategoryTab, setActiveCategoryTab] = useState<string>('all');
  const [copyStatus, setCopyStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [catalog, setCatalog] = useState<PublicCatalogData | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicCatalog(true).then((data) => {
      if (active && data) setCatalog(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const areaPresets =
    catalog && catalog.areas.length > 0 ? catalog.areas.map((a) => a.name) : AREA_PRESETS;
  const activityOptions =
    catalog && catalog.categories.length > 0
      ? catalog.categories.map((c) => c.name)
      : ACTIVITIES;
  const tagOptions = catalog?.tags ?? [];

  const toggleActivity = (item: ActivityType) => {
    setActivities((prev) =>
      prev.includes(item)
        ? prev.length === 1
          ? prev
          : prev.filter((a) => a !== item)
        : [...prev, item]
    );
  };

  const toggleTag = (tagName: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

  const drawShuffledDeck = (targetBudget: number, keepLiked: boolean) => {
    const excludeBaseIds = keepLiked
      ? recommendedPlaces.map((p) => p.id.replace(/^solo-/, '').split('-').slice(0, -2).join('-'))
      : [];

    const liveMatches = catalog
      ? selectCatalogPlacesForSolo(
          catalog.places,
          {
            desire: desire.trim(),
            area: area.trim() || 'Quận 1',
            activities,
            tags: selectedTags,
            maxBudgetVnd: targetBudget,
          },
          Number.POSITIVE_INFINITY
        )
      : [];

    let combinedPlaces: PlaceOption[];
    if (liveMatches.length > 0) {
      // Show ALL matching real places from Admin Supabase without capping at 12
      combinedPlaces = liveMatches;
    } else {
      const { places: fallbackPlaces } = buildPlacesForSolo({
        desire: desire.trim(),
        area: area.trim() || 'Quận 1',
        activities,
        maxBudgetVnd: targetBudget,
        excludeIds: excludeBaseIds,
      });
      combinedPlaces = fallbackPlaces;
    }

    setRecommendedPlaces(combinedPlaces);
    setVotes({});
    setHistoryIds([]);
    setExitDirection(null);
    setActiveCategoryTab('all');
    if (!keepLiked) setLikedPlaces([]);
    setCopyStatus(null);
  };

  const handleGenerate = (e: FormEvent) => {
    e.preventDefault();
    const parsedBudget = parseVndInput(rawBudgetInput) || budgetVnd;
    if (parsedBudget < MIN_BUDGET_VND || parsedBudget > MAX_BUDGET_VND) {
      setBudgetError('Mức chi từ 50.000 ₫ đến 100.000.000 ₫.');
      return;
    }
    setBudgetError('');
    setBudgetVnd(parsedBudget);
    drawShuffledDeck(parsedBudget, false);
    setStage('swipe');
  };

  const soloPlaceMatchesCategory = (place: PlaceOption, catName: string): boolean => {
    const target = catName.trim().toLowerCase();
    if (!target) return true;
    if (place.category.trim().toLowerCase() === target) return true;
    return Boolean(place.categoryNames?.some((cn) => cn.trim().toLowerCase() === target));
  };

  const soloCategoryTabs = useMemo(() => {
    const names: string[] = [];
    const seen = new Set<string>();
    const addName = (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      names.push(clean);
    };
    activityOptions.forEach(addName);
    for (const p of recommendedPlaces) {
      if (p.categoryNames && p.categoryNames.length > 0) {
        p.categoryNames.forEach(addName);
      } else {
        addName(p.category);
      }
    }
    return names
      .map((name) => ({
        name,
        count: recommendedPlaces.filter((p) => soloPlaceMatchesCategory(p, name)).length,
      }))
      .filter((t) => t.count > 0);
  }, [activityOptions, recommendedPlaces]);

  const filteredSoloPlaces =
    activeCategoryTab === 'all'
      ? recommendedPlaces
      : recommendedPlaces.filter((p) => soloPlaceMatchesCategory(p, activeCategoryTab));

  const totalPlaces = recommendedPlaces.length;
  const votedCount = Object.keys(votes).length;
  const unvotedPlaces = filteredSoloPlaces.filter((p) => !votes[p.id]);
  const totalUnvotedCount = recommendedPlaces.filter((p) => !votes[p.id]).length;
  const activePlace = unvotedPlaces[0] || null;
  const upcomingStack = unvotedPlaces.slice(1, 3);

  const getSoloBudgetFit = (place: PlaceOption): 'fit' | 'stretch' | 'over' => {
    if (place.priceMax <= budgetVnd) return 'fit';
    if (place.priceMin <= budgetVnd) return 'stretch';
    return 'over';
  };

  // Track real place_impression when viewing a Supabase place in Solo swipe mode
  useEffect(() => {
    if (stage !== 'swipe' || !activePlace?.supabasePlaceId) return;
    trackPlaceAnalyticsEvent({
      placeId: activePlace.supabasePlaceId,
      eventType: 'place_impression',
      roomId: null,
    });
  }, [stage, activePlace?.supabasePlaceId]);

  const handleVote = (place: PlaceOption, vote: PlaceVoteValue) => {
    if (place.supabasePlaceId) {
      trackPlaceAnalyticsEvent({
        placeId: place.supabasePlaceId,
        eventType: vote === 'like' ? 'place_like' : 'place_skip',
        roomId: null,
      });
    }
    setExitDirection(vote);
    setVotes((prev) => ({ ...prev, [place.id]: vote }));
    setHistoryIds((prev) => [...prev.filter((id) => id !== place.id), place.id]);
    if (vote === 'like') {
      setLikedPlaces((prev) =>
        prev.some((p) => p.name === place.name) ? prev : [...prev, place]
      );
    } else {
      setLikedPlaces((prev) => prev.filter((p) => p.id !== place.id));
    }
  };

  const handleUndo = () => {
    if (historyIds.length === 0) return;
    const lastId = historyIds[historyIds.length - 1];
    setExitDirection(null);
    setHistoryIds((prev) => prev.slice(0, -1));
    setVotes((prev) => {
      const next = { ...prev };
      delete next[lastId];
      return next;
    });
    setLikedPlaces((prev) => prev.filter((p) => p.id !== lastId));
  };

  // Smooth keyboard swiping on desktop
  useEffect(() => {
    if (stage !== 'swipe' || !activePlace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleVote(activePlace, 'like');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleVote(activePlace, 'skip');
      } else if ((e.key === 'z' || e.key === 'Z') && historyIds.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, activePlace, historyIds.length]);

  const handleCopySoloPlan = async () => {
    const names = likedPlaces.map((p) => `${p.name} (${p.area})`).join(', ');
    const summary = `Đi cá nhân (${area || 'Quận 1'}) | ≤ ${formatVnd(
      budgetVnd
    )} | Đã chọn: ${names}`;
    const res = await copyToClipboard(summary);
    setCopyStatus(res);
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16 space-y-6">
      <ModeSwitcher
        mode="solo"
        onChangeMode={(next) => {
          if (next === 'group') onSwitchToGroup();
        }}
      />

      {stage === 'input' ? (
        <section className="max-w-3xl mx-auto">
          <form
            onSubmit={handleGenerate}
            noValidate
            className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 space-y-6"
          >
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
              Bạn muốn đi đâu?
            </h1>

            <div className="space-y-2.5">
              <input
                id="solo-desire"
                type="text"
                value={desire}
                onChange={(e) => setDesire(e.target.value)}
                placeholder="Ví dụ: Ăn ốc, cà phê sân vườn, rooftop..."
                aria-label="Mong muốn đi đâu"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <div className="flex flex-wrap gap-2">
                {QUICK_TAGS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDesire(preset.text);
                      setActivities(preset.activities);
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-slate-100 hover:bg-orange-50 text-xs font-semibold text-slate-700 hover:text-orange-700 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Area with 7 Requested Quick Presets */}
            <div className="space-y-2">
              <label htmlFor="solo-area" className="block text-sm font-semibold text-slate-900">
                Khu vực
              </label>
              <input
                id="solo-area"
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Chọn nhanh bên dưới hoặc nhập khu vực..."
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <div className="flex flex-wrap gap-2">
                {areaPresets.map((preset) => {
                  const selected = area.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <button
                      key={preset}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setArea(preset)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap ${
                        selected
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Activity Categories (Synced from Admin CMS) */}
            <div className="space-y-2">
              <span className="block text-sm font-semibold text-slate-900">Loại hoạt động</span>
              <div className="flex flex-wrap gap-2">
                {activityOptions.map((item) => {
                  const active = activities.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleActivity(item)}
                      className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                        active
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                      <span>{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Tags from Admin CMS */}
            {tagOptions.length > 0 && (
              <div className="space-y-2">
                <span className="block text-sm font-semibold text-slate-900">
                  Tags gợi ý <span className="text-xs font-normal text-slate-400">(tùy chọn)</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {tagOptions.map((tag) => {
                    const active = selectedTags.includes(tag.name);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTag(tag.name)}
                        className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700'
                        }`}
                      >
                        #{tag.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <BudgetSliderInput
              id="solo-budget"
              label="Mức chi tối đa"
              valueVnd={budgetVnd}
              rawInput={rawBudgetInput}
              error={budgetError}
              onChangeAmount={(amt, formatted) => {
                setBudgetVnd(amt);
                setRawBudgetInput(formatted);
                setBudgetError('');
              }}
              onChangeRawInput={(formatted) => {
                setRawBudgetInput(formatted);
                const parsed = parseVndInput(formatted);
                if (parsed >= MIN_BUDGET_VND && parsed <= MAX_BUDGET_VND) {
                  setBudgetVnd(parsed);
                  setBudgetError('');
                }
              }}
            />

            <button
              type="submit"
              className="w-full min-h-[50px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all"
            >
              <span>Đề xuất địa điểm</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </section>
      ) : (
        <section className="space-y-6">
          {/* Compact Top Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-mono font-semibold text-orange-600 tabular-nums">
                {area || 'Quận 1'} · ≤ {formatVnd(budgetVnd)}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
                {desire.trim() || activities.join(' · ')}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Kiểu thẻ"
                className="inline-flex items-center p-1 bg-slate-200/75 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={cardStyle === 'static'}
                  onClick={() => setCardStyle('static')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    cardStyle === 'static'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Thẻ ảnh</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={cardStyle === 'video'}
                  onClick={() => setCardStyle('video')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    cardStyle === 'video'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>Video review</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => drawShuffledDeck(budgetVnd, true)}
                className="min-h-[42px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Đổi bộ ngẫu nhiên</span>
              </button>

              <button
                type="button"
                onClick={() => setStage('input')}
                className="min-h-[42px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Sửa</span>
              </button>
            </div>
          </div>

          {/* Dynamic Category Filter Tabs (Synced with Admin Categories) */}
          {soloCategoryTabs.length > 1 && (
            <div
              role="tablist"
              aria-label="Lọc theo loại hoạt động"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeCategoryTab === 'all'}
                onClick={() => setActiveCategoryTab('all')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
                  activeCategoryTab === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Tất cả ({totalPlaces})
              </button>
              {soloCategoryTabs.map((tab) => {
                const selected = activeCategoryTab === tab.name;
                return (
                  <button
                    key={tab.name}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveCategoryTab(tab.name)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700'
                    }`}
                  >
                    {tab.name} ({tab.count})
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Layered Swipe Deck */}
            <div className="lg:col-span-7 max-w-[430px] w-full mx-auto lg:mx-0 space-y-5">
              <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-orange-600 rounded-full transition-all duration-300 ease-out"
                  style={{
                    width: `${totalPlaces > 0 ? Math.round((votedCount / totalPlaces) * 100) : 0}%`,
                  }}
                />
              </div>

              {activePlace ? (
                <div className="space-y-6">
                  <div className="relative pt-1 pb-5">
                    {upcomingStack
                      .slice()
                      .reverse()
                      .map((peekPlace, revIdx) => {
                        const depth = upcomingStack.length - revIdx;
                        return (
                          <div
                            key={peekPlace.id}
                            aria-hidden="true"
                            style={{
                              transform: `translateY(${depth * 11}px) scale(${1 - depth * 0.045})`,
                              opacity: depth === 1 ? 0.85 : 0.45,
                            }}
                            className="pointer-events-none absolute inset-x-0 top-1 bottom-5 rounded-[28px] overflow-hidden bg-slate-900 border border-slate-200/70 shadow-md transition-all duration-300"
                          >
                            <PlaceImage place={peekPlace} className="w-full h-full opacity-80" />
                            <div className="absolute inset-0 bg-slate-950/35" />
                          </div>
                        );
                      })}

                    <div className="relative z-10">
                      <AnimatePresence mode="wait" custom={exitDirection}>
                        <PlaceSwipeCard
                          key={`${activePlace.id}-${cardStyle}`}
                          place={activePlace}
                          cardStyle={cardStyle}
                          budgetFit={getSoloBudgetFit(activePlace)}
                          currentVote={votes[activePlace.id]}
                          isBookmarked={Boolean(user && isFavorited('place', activePlace.id))}
                          onToggleBookmark={() => {
                            if (!user) {
                              onRequireAuth?.();
                              return;
                            }
                            toggleFavorite({
                              itemType: 'place',
                              itemId: activePlace.id,
                              title: activePlace.name,
                              subtitle: formatPriceRange(activePlace.priceMin, activePlace.priceMax),
                              area: activePlace.area,
                              imageUrl: activePlace.imageUrl,
                              googleMapsUrl: activePlace.googleMapsUrl,
                              roomCode: '',
                            });
                          }}
                          onOpenMap={() => {
                            if (activePlace.supabasePlaceId) {
                              trackPlaceAnalyticsEvent({
                                placeId: activePlace.supabasePlaceId,
                                eventType: 'place_open_map',
                                roomId: null,
                              });
                            }
                          }}
                          onVote={(v) => handleVote(activePlace, v)}
                        />
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Sculpted Circular Action Dock */}
                  <div className="flex items-center justify-center gap-4 pt-1">
                    <button
                      type="button"
                      onClick={() => handleVote(activePlace, 'skip')}
                      aria-label="Bỏ qua địa điểm này"
                      className="w-16 h-16 rounded-full bg-white border border-slate-200 text-rose-600 shadow-md hover:shadow-lg hover:border-rose-300 hover:bg-rose-50 hover:scale-105 active:scale-95 inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <X className="w-7 h-7 stroke-[2.5]" />
                    </button>

                    <button
                      type="button"
                      disabled={historyIds.length === 0}
                      onClick={handleUndo}
                      aria-label="Hoàn tác"
                      className="w-12 h-12 rounded-full bg-white border border-slate-200 text-slate-600 shadow-sm hover:bg-slate-100 hover:text-slate-900 hover:scale-105 active:scale-95 disabled:opacity-35 inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                    >
                      <RotateCcw className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleVote(activePlace, 'like')}
                      aria-label="Thích địa điểm này"
                      className="w-16 h-16 rounded-full bg-orange-600 text-white shadow-lg shadow-orange-600/25 hover:bg-orange-700 hover:scale-105 active:scale-95 inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                    >
                      <Heart className="w-7 h-7 fill-white" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                    <Check className="w-6 h-6" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 font-display">
                    {activeCategoryTab !== 'all' && totalUnvotedCount > 0
                      ? `Đã quẹt hết mục "${activeCategoryTab}"`
                      : 'Đã quẹt hết lượt này'}
                  </h3>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {activeCategoryTab !== 'all' && totalUnvotedCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setActiveCategoryTab('all')}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <span>Xem tất cả ({totalUnvotedCount} còn lại)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => drawShuffledDeck(budgetVnd, true)}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>Quẹt thêm ngẫu nhiên</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setStage('input')}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors"
                    >
                      Đổi mong muốn
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Spoiler-free Liked Places Panel */}
            <aside className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">Lựa chọn của bạn</h3>
                <span className="text-xs font-mono font-bold text-orange-600 tabular-nums">
                  {likedPlaces.length} quán
                </span>
              </div>

              {likedPlaces.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-7 text-center text-sm text-slate-500">
                  Chưa chọn quán nào
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="divide-y divide-slate-100">
                    {likedPlaces.map((place) => (
                      <motion.div
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={place.id}
                        className="py-3 first:pt-1 flex items-start gap-3"
                      >
                        <div className="w-16 h-14 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                          <PlaceImage place={place} className="w-full h-full" />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-bold text-slate-900 leading-snug truncate">
                              {place.name}
                            </h4>
                            <button
                              type="button"
                              onClick={() =>
                                setLikedPlaces((prev) => prev.filter((p) => p.id !== place.id))
                              }
                              aria-label={`Xóa ${place.name}`}
                              className="min-w-[32px] min-h-[32px] -mr-1 -mt-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors shrink-0"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-xs font-mono text-slate-600 tabular-nums">
                            {formatPriceRange(place.priceMin, place.priceMax)}
                          </p>
                          <a
                            href={place.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (place.supabasePlaceId) {
                                trackPlaceAnalyticsEvent({
                                  placeId: place.supabasePlaceId,
                                  eventType: 'place_open_map',
                                  roomId: null,
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Google Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <button
                      type="button"
                      onClick={handleCopySoloPlan}
                      className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-800 active:scale-[0.98] transition-all"
                    >
                      {copyStatus?.ok ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>Sao chép danh sách</span>
                    </button>
                    {copyStatus && (
                      <p
                        role="status"
                        className={`text-xs font-medium ${
                          copyStatus.ok ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {copyStatus.message}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </section>
      )}
    </main>
  );
}
