import { useMemo, useState } from 'react';
import {
  ChevronDown,
  MessageCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  FAQ_CATEGORY_LABELS,
  FAQ_ITEMS,
  FaqCategory,
  ROLE_SCENARIOS,
  SCENARIO_ROLE_LABELS,
  ScenarioRole,
} from '../data/scenariosAndFaq';

interface ScenariosAndFaqViewProps {
  mode: 'scenarios' | 'faq';
  isAdmin: boolean;
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  חייל: 'bg-slate-100 text-slate-800 border-slate-200',
  מפקד: 'bg-[#EEF2F7] text-[#1B365D] border-[#CBD5E1]',
  'חופ״ל': 'bg-emerald-50 text-emerald-900 border-emerald-200',
  תורנויות: 'bg-amber-50 text-amber-900 border-amber-200',
  מערכת: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  אדמין: 'bg-[#1B365D] text-white border-[#1B365D]',
};

export function ScenariosAndFaqView({ mode, isAdmin }: ScenariosAndFaqViewProps) {
  const [roleFilter, setRoleFilter] = useState<'all' | ScenarioRole>('all');
  const [faqCategory, setFaqCategory] = useState<'all' | FaqCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openScenarioId, setOpenScenarioId] = useState<string | null>('cmd-reminder');
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-rem-how');

  const visibleScenarios = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ROLE_SCENARIOS.filter((s) => {
      if (s.adminOnly && !isAdmin) return false;
      if (roleFilter !== 'all' && s.role !== roleFilter) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.trigger.toLowerCase().includes(q) ||
        s.result.toLowerCase().includes(q) ||
        s.securityNote.toLowerCase().includes(q) ||
        s.roleLabel.toLowerCase().includes(q) ||
        s.steps.some(
          (st) => st.action.toLowerCase().includes(q) || st.actor.toLowerCase().includes(q)
        )
      );
    });
  }, [isAdmin, roleFilter, searchQuery]);

  const visibleFaq = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      if (item.adminOnly && !isAdmin) return false;
      if (faqCategory !== 'all' && item.category !== faqCategory) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q)
      );
    });
  }, [isAdmin, faqCategory, searchQuery]);

  const roleKeys: ScenarioRole[] = isAdmin
    ? ['soldier', 'commander', 'medic', 'duty', 'admin']
    : ['soldier', 'commander', 'medic', 'duty'];

  const faqKeys: FaqCategory[] = isAdmin
    ? ['reminders', 'security', 'usage', 'admin']
    : ['reminders', 'security', 'usage'];

  return (
    <div className="space-y-4">
      {/* Compact Search + Filters */}
      <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 sm:p-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              mode === 'scenarios'
                ? 'חיפוש תסריט לפי תפקיד, פעולה או מילת מפתח...'
                : 'חיפוש בשאלות ותשובות...'
            }
            className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] py-2 pr-9 pl-8 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1B365D] focus:bg-white sm:text-sm"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="נקה חיפוש"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {mode === 'scenarios' ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                roleFilter === 'all'
                  ? 'bg-[#1B365D] text-white'
                  : 'border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D]'
              }`}
            >
              הכל
            </button>
            {roleKeys.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  roleFilter === role
                    ? 'bg-[#1B365D] text-white'
                    : 'border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D]'
                }`}
              >
                {SCENARIO_ROLE_LABELS[role]}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFaqCategory('all')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                faqCategory === 'all'
                  ? 'bg-[#1B365D] text-white'
                  : 'border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D]'
              }`}
            >
              הכל
            </button>
            {faqKeys.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFaqCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  faqCategory === cat
                    ? 'bg-[#1B365D] text-white'
                    : 'border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D]'
                }`}
              >
                {FAQ_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Commander Reminder Summary Banner (contextual highlight) */}
      {(mode === 'faq' && (faqCategory === 'all' || faqCategory === 'reminders')) && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs leading-relaxed text-emerald-950">
          <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
          <div>
            <strong className="font-bold">שורה תחתונה על תזכורות למפקדים:</strong>{' '}
            אין שרת התראות Push מרכזי ברקע — התזכורת יוצאת ב-3 ערוצים משלימים: תצוגה חיה
            בדשבורד המפקד, כפתור <strong>״תזכורת WhatsApp״</strong> מתוך טבלת המעקב של החופ״ל
            (נקי מפרטים רפואיים וטלפונים), וייצוא/סנכרון ל-<strong>Google Calendar</strong> להתראות
            Push בנייד.
          </div>
        </div>
      )}

      {/* SCENARIOS LIST */}
      {mode === 'scenarios' && (
        <div className="space-y-2.5">
          {visibleScenarios.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-10 text-center text-sm text-[#64748B]">
              לא נמצאו תסריטים התואמים לחיפוש או לסינון שנבחר.
            </div>
          ) : (
            visibleScenarios.map((scenario) => {
              const isOpen = openScenarioId === scenario.id;
              return (
                <article
                  key={scenario.id}
                  className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenScenarioId(isOpen ? null : scenario.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-right transition-colors hover:bg-[#F8FAFC]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                            ROLE_BADGE_STYLES[scenario.roleLabel] ||
                            'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          {scenario.roleLabel}
                        </span>
                        <h3 className="text-sm font-bold text-[#0F172A]">{scenario.title}</h3>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">{scenario.trigger}</p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="space-y-3 border-t border-[#F1F5F9] bg-[#F8FAFC]/60 px-4 py-3.5">
                      <ol className="space-y-2 text-xs leading-relaxed text-[#0F172A] sm:text-sm">
                        {scenario.steps.map((step, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1B365D] font-mono text-[10px] font-bold text-white">
                              {i + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span
                                className={`ml-1.5 inline-block rounded border px-1.5 py-0 text-[10px] font-semibold ${
                                  ROLE_BADGE_STYLES[step.actor] ||
                                  'border-slate-200 bg-white text-slate-700'
                                }`}
                              >
                                {step.actor}
                              </span>
                              <span>{step.action}</span>
                            </div>
                          </li>
                        ))}
                      </ol>

                      <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#334155]">
                        <strong className="font-semibold text-[#15803D]">תוצאה: </strong>
                        {scenario.result}
                      </div>

                      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                        <ShieldCheck
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309]"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-semibold">דגש בלמ״ס: </strong>
                          {scenario.securityNote}
                        </span>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}

      {/* FAQ LIST */}
      {mode === 'faq' && (
        <div className="space-y-2">
          {visibleFaq.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-10 text-center text-sm text-[#64748B]">
              לא נמצאו שאלות התואמות לחיפוש או לקטגוריה שנבחרה.
            </div>
          ) : (
            visibleFaq.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3 text-right transition-colors hover:bg-[#F8FAFC]"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="mb-1 inline-block text-[10px] font-semibold text-[#1B365D]">
                        {FAQ_CATEGORY_LABELS[item.category]}
                      </span>
                      <h3 className="text-sm font-bold leading-snug text-[#0F172A]">
                        {item.question}
                      </h3>
                    </div>
                    <ChevronDown
                      className={`mt-1 h-4 w-4 shrink-0 text-[#64748B] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#F1F5F9] bg-[#F8FAFC]/60 px-4 py-3 text-xs leading-relaxed text-[#334155] sm:text-sm">
                      {item.answer}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
