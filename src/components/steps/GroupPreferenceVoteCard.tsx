import { useEffect, useMemo, useState } from 'react';
import { Check, HelpCircle, Lock, TrendingUp, Users } from 'lucide-react';
import { AREA_OPTIONS, buildCategoryTree, CATEGORY_OPTIONS } from '../../constants/placeTaxonomy';
import {
  fetchPublicCatalog,
  PublicCatalogData,
  rankCatalogPlacesForRoom,
} from '../../services/publicCatalogService';
import { GroupPreferenceVote, MemberRecord, PlaceOption, RoomData } from '../../types/room';
import { aggregateGroupPreferenceVotes } from '../../utils/placeRanking';
import { SelectionModeIntroModal } from '../SelectionModeIntroModal';

interface GroupPreferenceVoteCardProps {
  room: RoomData;
  currentMember: MemberRecord;
  onSavePreferenceVote: (vote: GroupPreferenceVote) => void;
  onLockGroupPreferences: (params: {
    area: string;
    activities: string[];
    places: PlaceOption[];
  }) => void;
}

export function GroupPreferenceVoteCard({
  room,
  currentMember,
  onSavePreferenceVote,
  onLockGroupPreferences,
}: GroupPreferenceVoteCardProps) {
  const [catalog, setCatalog] = useState<PublicCatalogData | null>(null);
  const [selectedAreas, setSelectedAreas] = useState<string[]>(
    () => currentMember.preferenceVote?.areas ?? []
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    () => currentMember.preferenceVote?.categories ?? []
  );
  const [activeParentSlug, setActiveParentSlug] = useState<string>('food');
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchPublicCatalog(false).then((data) => {
      if (active && data) setCatalog(data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (currentMember.preferenceVote) {
      setSelectedAreas(currentMember.preferenceVote.areas ?? []);
      setSelectedCategories(currentMember.preferenceVote.categories ?? []);
    }
  }, [currentMember.id, currentMember.preferenceVote?.updatedAt]);

  const areaOptions = useMemo(
    () =>
      catalog && catalog.areas.length > 0
        ? catalog.areas.map((a) => a.name)
        : AREA_OPTIONS.map((a) => a.label),
    [catalog]
  );

  const categoryTree = useMemo(() => {
    if (catalog && catalog.categories.length > 0) {
      const tree = buildCategoryTree(catalog.categories);
      if (tree.some((node) => node.children.length > 0)) {
        return tree
          .filter((node) => node.children.length > 0)
          .map((node) => ({
            parentName: node.parent.name,
            parentSlug: node.parent.slug,
            children: node.children.map((c) => ({ name: c.name, slug: c.slug })),
          }));
      }
    }
    return CATEGORY_OPTIONS.map((p) => ({
      parentName: p.label,
      parentSlug: p.slug,
      children: p.subCategories.map((s) => ({ name: s.label, slug: s.slug })),
    }));
  }, [catalog]);

  useEffect(() => {
    if (categoryTree.length > 0 && !categoryTree.some((g) => g.parentSlug === activeParentSlug)) {
      setActiveParentSlug(categoryTree[0].parentSlug);
    }
  }, [categoryTree, activeParentSlug]);

  const activeGroup = useMemo(
    () => categoryTree.find((g) => g.parentSlug === activeParentSlug) ?? categoryTree[0],
    [categoryTree, activeParentSlug]
  );

  const summary = useMemo(
    () => aggregateGroupPreferenceVotes(room.members.map((m) => m.preferenceVote)),
    [room.members]
  );

  const toggleArea = (name: string) => {
    setSelectedAreas((prev) => {
      const next = prev.includes(name)
        ? prev.filter((a) => a !== name)
        : prev.length >= 2
          ? [...prev.slice(1), name]
          : [...prev, name];
      onSavePreferenceVote({ areas: next, categories: selectedCategories, updatedAt: Date.now() });
      return next;
    });
  };

  const toggleCategory = (name: string) => {
    setSelectedCategories((prev) => {
      const next = prev.includes(name)
        ? prev.filter((c) => c !== name)
        : prev.length >= 3
          ? [...prev.slice(1), name]
          : [...prev, name];
      onSavePreferenceVote({ areas: selectedAreas, categories: next, updatedAt: Date.now() });
      return next;
    });
  };

  const handleHostLockAndOpenDeck = () => {
    const winningAreaLabel =
      summary.winningAreas.length > 0
        ? summary.winningAreas.join(' · ')
        : selectedAreas.length > 0
          ? selectedAreas.join(' · ')
          : areaOptions[0] || 'TP.HCM';
    const winningCategories =
      summary.winningCategories.length > 0
        ? summary.winningCategories
        : selectedCategories.length > 0
          ? selectedCategories
          : ['Ăn uống'];

    const pool = catalog?.places ?? room.places;
    const ranked = rankCatalogPlacesForRoom(pool, {
      title: room.title,
      area: winningAreaLabel,
      activities: winningCategories,
      catalog,
      maxCount: 60,
    });

    const sameAreaPlaces = pool.filter((p) => {
      const targetAreas = (summary.winningAreas.length > 0 ? summary.winningAreas : selectedAreas)
        .map((a) => a.trim().toLowerCase())
        .filter(Boolean);
      if (targetAreas.length === 0) return true;
      const pArea = (p.area || '').toLowerCase();
      return targetAreas.some((ta) => pArea.includes(ta) || ta.includes(pArea));
    });

    const finalPlaces =
      ranked.primaryPlaces.length > 0
        ? ranked.primaryPlaces
        : ranked.expandedPlaces.length > 0
          ? ranked.expandedPlaces
          : sameAreaPlaces.length > 0
            ? sameAreaPlaces.slice(0, 20)
            : pool.slice(0, 20);

    onLockGroupPreferences({
      area: winningAreaLabel,
      activities: winningCategories,
      places: finalPlaces,
    });
  };

  return (
    <section className="rounded-3xl border border-orange-200 bg-white p-4 sm:p-6 shadow-xs space-y-5">
      {/* Compact Header with '?' Fast-GIF Guide */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-orange-600 shrink-0" />
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Cả nhóm cùng vote Khu vực & Món
            </h3>
            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              aria-label="Xem hướng dẫn cách vote khu vực và món"
              title="Xem nhanh cách hoạt động"
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center shrink-0 transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Mỗi người chọn tối đa <strong>2 khu vực</strong> & <strong>3 món/hoạt động</strong>.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-right shrink-0">
          <p className="text-[10px] font-medium text-slate-500">Đã vote</p>
          <p className="text-sm font-extrabold font-mono text-orange-600 tabular-nums">
            {summary.totalVoters}/{Math.max(1, room.members.length)}
          </p>
        </div>
      </div>

      {/* 1. Area Vote Pills */}
      <div className="space-y-2">
        <span className="block text-xs font-bold text-slate-700">
          1. Khu vực ({selectedAreas.length}/2)
        </span>
        <div className="flex flex-wrap gap-2">
          {areaOptions.map((areaName) => {
            const active = selectedAreas.includes(areaName);
            const voteCount = summary.areaCounts.find((a) => a.name === areaName)?.count ?? 0;
            return (
              <button
                key={areaName}
                type="button"
                aria-pressed={active}
                onClick={() => toggleArea(areaName)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border inline-flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-orange-300'
                }`}
              >
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{areaName}</span>
                {voteCount > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-orange-100 text-orange-700'
                    }`}
                  >
                    {voteCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Compact Horizontal Group Tabs + Chips for Active Group Only */}
      <div className="space-y-3">
        <span className="block text-xs font-bold text-slate-700">
          2. Món ăn / Hoạt động ({selectedCategories.length}/3)
        </span>

        {/* Horizontal scrollable tab strip */}
        <div
          role="tablist"
          aria-label="Nhóm món ăn và hoạt động"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {categoryTree.map((group) => {
            const isTabActive = activeGroup?.parentSlug === group.parentSlug;
            const selectedInGroup = group.children.filter((c) =>
              selectedCategories.includes(c.name)
            ).length;
            return (
              <button
                key={group.parentSlug}
                type="button"
                role="tab"
                aria-selected={isTabActive}
                onClick={() => setActiveParentSlug(group.parentSlug)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  isTabActive
                    ? 'bg-orange-50 text-orange-700 border-orange-400'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white'
                }`}
              >
                <span>{group.parentName}</span>
                {selectedInGroup > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-mono inline-flex items-center justify-center">
                    {selectedInGroup}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Chips for active tab only */}
        {activeGroup && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 flex flex-wrap gap-2">
            {activeGroup.children.map((sub) => {
              const active = selectedCategories.includes(sub.name);
              const voteCount =
                summary.categoryCounts.find((c) => c.name === sub.name)?.count ?? 0;
              return (
                <button
                  key={sub.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCategory(sub.name)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-all ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                  }`}
                >
                  {active && <Check className="w-3 h-3 shrink-0" />}
                  <span>{sub.name}</span>
                  {voteCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-orange-100 text-orange-700'
                      }`}
                    >
                      {voteCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Consensus & Host Lock Button */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-orange-600" />
            <span>Đang dẫn đầu:</span>
          </p>
          <p className="text-xs text-slate-600">
            {summary.totalVoters > 0 ? (
              <>
                <strong>{summary.winningAreas.join(' · ') || 'Chưa chọn khu'}</strong> ·{' '}
                <strong>{summary.winningCategories.join(', ') || 'Chưa chọn món'}</strong>
              </>
            ) : (
              'Chưa có phiếu nào — hãy chọn ở trên nhé!'
            )}
          </p>
        </div>

        {currentMember.isHost ? (
          <button
            type="button"
            onClick={handleHostLockAndOpenDeck}
            className="h-11 px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm transition-colors"
          >
            <Lock className="w-4 h-4" />
            <span>Chốt & Mở danh sách quán</span>
          </button>
        ) : (
          <span className="text-xs font-medium text-slate-500">
            Đợi chủ phòng bấm <strong>Chốt & Mở danh sách quán</strong>.
          </span>
        )}
      </div>

      {/* Fast-GIF Guide Modal */}
      <SelectionModeIntroModal
        open={showGuideModal}
        initialMode="group_vote"
        onSelectMode={() => setShowGuideModal(false)}
        onClose={() => setShowGuideModal(false)}
      />
    </section>
  );
}
