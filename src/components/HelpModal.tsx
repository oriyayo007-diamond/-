import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Lightbulb,
  Presentation,
  Search,
  X,
} from 'lucide-react';
import { getTopicsForAudience, HelpTopic, HelpTopicId } from '../data/helpTopics';
import { useViewport } from '../hooks/useViewport';
import { useHelp } from './HelpContext';
import { IdMappingReference } from './IdMappingReference';
import { MobileThumb } from './MobileThumb';
import { ScenariosAndFaqView } from './ScenariosAndFaqView';
import { ShareAppButtons } from './ShareAppButtons';
import { TrainingDeckModal } from './TrainingDeckModal';
import { UnitDeployGuideSection } from './UnitDeployGuideSection';

function matchesQuery(topic: HelpTopic, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  return (
    topic.title.toLowerCase().includes(q) ||
    topic.shortDesc.toLowerCase().includes(q) ||
    topic.roleHint.toLowerCase().includes(q) ||
    topic.tip.toLowerCase().includes(q) ||
    topic.steps.some((step) => step.toLowerCase().includes(q))
  );
}

export function HelpModal() {
  const { isDesktop } = useViewport();
  const {
    isOpen,
    isAdmin,
    activeTopicId,
    activeAudience,
    closeHelp,
    setActiveTopicId,
    setActiveAudience,
  } = useHelp();
  const [searchQuery, setSearchQuery] = useState('');
  const [deckOpen, setDeckOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'guides' | 'scenarios' | 'faq'>('guides');

  const effectiveAudience = isAdmin ? activeAudience : 'user';

  const userTopicsAll = useMemo(() => getTopicsForAudience('user', isAdmin), [isAdmin]);
  const adminTopicsAll = useMemo(() => getTopicsForAudience('admin', isAdmin), [isAdmin]);

  const filteredUserTopics = useMemo(
    () => userTopicsAll.filter((t) => matchesQuery(t, isDesktop ? searchQuery : '')),
    [userTopicsAll, searchQuery, isDesktop]
  );
  const filteredAdminTopics = useMemo(
    () => adminTopicsAll.filter((t) => matchesQuery(t, isDesktop ? searchQuery : '')),
    [adminTopicsAll, searchQuery, isDesktop]
  );

  if (!isOpen && !deckOpen) return null;

  const allTopicsInAudience =
    effectiveAudience === 'admin' ? adminTopicsAll : userTopicsAll;
  const visibleTopics =
    effectiveAudience === 'admin' ? filteredAdminTopics : filteredUserTopics;

  const selectedIndex = activeTopicId
    ? visibleTopics.findIndex((t) => t.id === activeTopicId)
    : -1;
  const fallbackTopic = activeTopicId
    ? allTopicsInAudience.find((t) => t.id === activeTopicId) || null
    : null;
  const selectedTopic = selectedIndex >= 0 ? visibleTopics[selectedIndex] : fallbackTopic;

  function goRelative(delta: number) {
    const navList = visibleTopics.length > 0 ? visibleTopics : allTopicsInAudience;
    if (navList.length === 0) return;
    const currentIdx = activeTopicId ? navList.findIndex((t) => t.id === activeTopicId) : -1;
    const baseIdx = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = (baseIdx + delta + navList.length) % navList.length;
    setActiveTopicId(navList[nextIdx].id);
  }

  function handleClose() {
    setSearchQuery('');
    setModalTab('guides');
    closeHelp();
  }

  const navCount = visibleTopics.length > 0 ? visibleTopics.length : allTopicsInAudience.length;
  const navPosition =
    selectedIndex >= 0
      ? selectedIndex + 1
      : fallbackTopic
      ? allTopicsInAudience.findIndex((t) => t.id === fallbackTopic.id) + 1
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[1px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-topo-sand flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#E2D9C5] shadow-xl sm:rounded-2xl ${
          isDesktop ? 'max-w-5xl' : 'max-w-3xl'
        }`}
      >
        {/* Header — strictly "מדריך" + Training Deck + Share App buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-4 py-3 sm:px-6">
          <h2 id="help-modal-title" className="text-base font-bold text-[#0F172A] sm:text-lg">
            מדריך
          </h2>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <ShareAppButtons compact />
            <button
              type="button"
              onClick={() => setDeckOpen(true)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1B365D] bg-white px-3 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-[#EEF2F7]"
            >
              <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
              מצגת הדרכה
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="סגור מדריך"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#0F172A]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Primary Mode Tabs + Admin Audience Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-white px-4 py-2 sm:px-6">
          <div
            role="tablist"
            aria-label="חלקי מרכז העזרה"
            className="inline-flex w-full rounded-lg bg-[#E2E8F0]/70 p-1 sm:w-auto"
          >
            {[
              { id: 'guides' as const, label: 'מדריכים מצולמים' },
              { id: 'scenarios' as const, label: 'תסריטי מקרים' },
              { id: 'faq' as const, label: 'שאלות ותשובות (FAQ)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={modalTab === tab.id}
                onClick={() => setModalTab(tab.id)}
                className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors sm:flex-none sm:px-3.5 ${
                  modalTab === tab.id
                    ? 'bg-white text-[#1B365D] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {isAdmin && modalTab === 'guides' && (
            <div className="inline-flex w-full rounded-lg bg-[#E2E8F0]/70 p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setActiveAudience('user');
                  setActiveTopicId(null);
                }}
                className={`flex-1 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors sm:flex-none ${
                  effectiveAudience === 'user'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569]'
                }`}
              >
                משתמשים ({isDesktop && searchQuery.trim() ? filteredUserTopics.length : userTopicsAll.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveAudience('admin');
                  setActiveTopicId(null);
                }}
                className={`flex-1 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors sm:flex-none ${
                  effectiveAudience === 'admin'
                    ? 'bg-[#1B365D] text-white shadow-xs'
                    : 'text-[#475569]'
                }`}
              >
                אדמין ({isDesktop && searchQuery.trim() ? filteredAdminTopics.length : adminTopicsAll.length})
              </button>
            </div>
          )}
        </div>

        {/* Content Area */}
        {modalTab !== 'guides' ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <ScenariosAndFaqView mode={modalTab} isAdmin={isAdmin} />
          </div>
        ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {isDesktop && (
            <aside
              aria-label="אינדקס וחיפוש במדריך"
              className="flex w-72 shrink-0 flex-col border-l border-[#E2E8F0] bg-white"
            >
              <div className="border-b border-[#F1F5F9] p-3">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="חיפוש במדריך..."
                    aria-label="חיפוש במדריך"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] py-2 pr-8 pl-8 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1B365D] focus:bg-white"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="נקה חיפוש"
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2">
                <p className="px-2 pb-1.5 pt-1 text-[11px] font-semibold text-[#64748B]">
                  אינדקס נושאים ({visibleTopics.length})
                </p>

                <button
                  type="button"
                  onClick={() => setActiveTopicId(null)}
                  className={`mb-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-right text-xs font-medium transition-colors ${
                    !selectedTopic
                      ? 'bg-[#EEF2F7] font-semibold text-[#1B365D]'
                      : 'text-[#475569] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <Grid2x2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>כל התמונות</span>
                </button>

                {visibleTopics.length === 0 ? (
                  <p className="px-2.5 py-4 text-center text-xs text-[#64748B]">
                    לא נמצאו תוצאות לחיפוש
                  </p>
                ) : (
                  <nav className="space-y-0.5" aria-label="רשימת נושאי המדריך">
                    {visibleTopics.map((topic, idx) => {
                      const isSelected = selectedTopic?.id === topic.id;
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          onClick={() => setActiveTopicId(topic.id)}
                          className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-right transition-colors ${
                            isSelected
                              ? 'bg-[#1B365D] text-white'
                              : 'text-[#334155] hover:bg-[#F5F6F8]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                              isSelected ? 'text-slate-200' : 'text-[#94A3B8]'
                            }`}
                          >
                            {idx + 1}.
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold">
                              {topic.title}
                            </span>
                            <span
                              className={`block truncate text-[10px] ${
                                isSelected ? 'text-slate-200' : 'text-[#64748B]'
                              }`}
                            >
                              {topic.roleHint}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </nav>
                )}
              </div>
            </aside>
          )}

          {/* Main Body: Thumbnail Grid or Enlarged Detail */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {!selectedTopic ? (
              visibleTopics.length === 0 ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center">
                  <p className="text-sm font-medium text-[#0F172A]">
                    לא נמצאו נושאים התואמים לחיפוש
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-3 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1B365D] hover:border-[#1B365D]"
                  >
                    נקה חיפוש
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                  {visibleTopics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => setActiveTopicId(topic.id as HelpTopicId)}
                      className="flex flex-col items-center rounded-xl border border-[#E2E8F0] bg-white p-2.5 text-right transition-colors hover:border-[#1B365D]"
                    >
                      <div className="w-full py-1">
                        <MobileThumb topicId={topic.id} size="sm" />
                      </div>
                      <div className="mt-2 w-full">
                        <p className="text-xs font-bold leading-snug text-[#0F172A] sm:text-sm">
                          {topic.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#64748B]">
                          {topic.shortDesc}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-12">
                {/* Large Mobile Preview */}
                <div className="flex flex-col items-center sm:col-span-5">
                  <MobileThumb topicId={selectedTopic.id} size="lg" />
                  <span className="mt-2 font-mono text-[11px] text-[#64748B] tabular-nums">
                    {navPosition} / {navCount}
                  </span>
                </div>

                {/* Step-by-step instructions */}
                <div className="space-y-4 sm:col-span-7">
                  <div>
                    <h3 className="text-base font-bold text-[#0F172A] sm:text-lg">
                      {selectedTopic.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">{selectedTopic.roleHint}</p>
                  </div>

                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                    <p className="mb-3 text-xs font-semibold text-[#1B365D]">
                      הוראות ביצוע קצרות
                    </p>
                    <ol className="space-y-3 text-sm leading-relaxed text-[#0F172A]">
                      {selectedTopic.steps.map((step, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1B365D] font-mono text-[11px] font-bold text-white">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs leading-relaxed text-[#334155]">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold text-[#0F172A]">טיפ: </strong>
                      {selectedTopic.tip}
                    </span>
                  </div>
                </div>

                {selectedTopic.id === 'id-mapping-policy' && (
                  <div className="sm:col-span-12">
                    <IdMappingReference />
                  </div>
                )}

                {selectedTopic.id === 'admin-separate-unit' && (
                  <div className="sm:col-span-12">
                    <UnitDeployGuideSection compact />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] bg-white px-4 py-3 sm:px-6">
          {modalTab === 'guides' && selectedTopic ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTopicId(null)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F172A] hover:border-[#1B365D]"
              >
                <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
                כל התמונות
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => goRelative(-1)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#0F172A]"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  הקודם
                </button>
                <button
                  type="button"
                  onClick={() => goRelative(1)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#1B365D] px-3.5 text-xs font-semibold text-white"
                >
                  הבא
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[40px] w-full rounded-lg bg-[#1B365D] px-4 text-xs font-semibold text-white sm:mr-auto sm:w-auto"
            >
              סגור
            </button>
          )}
        </div>
      </div>

      <TrainingDeckModal
        open={deckOpen}
        isAdmin={isAdmin}
        onClose={() => setDeckOpen(false)}
        onOpenGuideTopic={(topicId) => setActiveTopicId(topicId ?? null)}
      />
    </div>
  );
}
