import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { IdMappingReference } from './IdMappingReference';
import { MobileThumb } from './MobileThumb';
import { HelpTopicId } from '../data/helpTopics';

interface TrainingDeckModalProps {
  open: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onOpenGuideTopic?: (topicId?: HelpTopicId) => void;
}

const SLIDE_TITLES = [
  'פתיחה',
  'רעיון ויתרונות',
  'ביטחון שדה (בלמ״ס)',
  'מבנה המזהה והרשאות',
  'לוח התאמה (בלמ״ס)',
  'זרימת עבודה ומסכים',
  'פעולות בסיסיות',
  'יומן, שיתוף וסנכרון',
  'ההדרכה בכל מסך',
] as const;

const TOTAL_SLIDES = SLIDE_TITLES.length;

export function TrainingDeckModal({
  open,
  isAdmin,
  onClose,
  onOpenGuideTopic,
}: TrainingDeckModalProps) {
  const [slide, setSlide] = useState(0);
  const [basicPreview, setBasicPreview] = useState<'login-unit' | 'soldier-request' | 'commander-approve'>('login-unit');

  useEffect(() => {
    if (!open) return;
    setSlide(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
      } else if (e.key === 'ArrowRight') {
        setSlide((s) => Math.max(0, s - 1));
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const progressPct = Math.round(((slide + 1) / TOTAL_SLIDES) * 100);

  function goNext() {
    setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
  }

  function goPrev() {
    setSlide((s) => Math.max(0, s - 1));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="מצגת הדרכה מקוצרת"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-[2px] sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl"
      >
        {/* Top Deck Chrome */}
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="./logo-emblem.png"
              alt="סמל חופ״לת"
              className="h-9 w-9 shrink-0 rounded-full object-cover shadow-xs"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#0F172A]">
                מצגת הדרכה · חופ״לת (בלמ״ס)
              </p>
              <p className="truncate text-[11px] text-[#64748B]">
                שקופית {slide + 1} מתוך {TOTAL_SLIDES} — {SLIDE_TITLES[slide]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור מצגת הדרכה"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-white hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Thin Progress Bar */}
        <div className="h-1 w-full bg-[#E2E8F0]">
          <div
            className="h-full bg-[#1B365D] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Slide Body */}
        <div className="bg-topo-sand flex-1 overflow-y-auto p-4 sm:p-8">
          {/* SLIDE 1: Cover */}
          {slide === 0 && (
            <div className="mx-auto flex min-h-[340px] max-w-3xl flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-gradient-to-b from-[#1B365D] to-[#132846] px-6 py-10 text-center text-white shadow-sm sm:px-10">
              <img
                src="./logo-emblem.png"
                alt="סמל חופ״לת"
                className="h-24 w-24 rounded-full border-2 border-white/40 object-cover shadow-md"
              />
              <p className="mt-5 text-xs font-semibold tracking-wider text-slate-300">
                בלמ״ס · תדריך משתמשים קצר
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold leading-tight sm:text-4xl">
                מערכת תיאום ומעקב חופ״לת
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
                פלטפורמה אנונימית ומהירה לתיאום בקשות, אישורי מפקדים, ניהול סלוטים,
                מעקב מועדים וחסימות תורנויות — מהנייד ומהמחשב.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-2 text-xs font-medium">
                {['חייל', 'מפקד כיתה / מ״מ / מ״פ', 'חופ״ל', 'משק תורנויות', 'אדמין'].map(
                  (role) => (
                    <span
                      key={role}
                      className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-white"
                    >
                      {role}
                    </span>
                  )
                )}
              </div>
            </div>
          )}

          {/* SLIDE 2: General Concept & Benefits */}
          {slide === 1 && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  הרעיון הכללי ויתרונות המערכת
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  מקום אחד מסודר שמחליף הודעות מפוזרות — בשמירה מלאה על פרטיות וסדר יחידתי.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  {
                    icon: Smartphone,
                    title: 'זמינה מכל נייד ומחשב (PWA)',
                    desc: 'ניתנת להתקנה על מסך הבית ב-Android, iPhone ומחשב ועובדת במהירות גם בתנאי שטח.',
                    accent: 'text-[#1B365D] bg-[#EEF2F7]',
                  },
                  {
                    icon: CheckCircle2,
                    title: 'בקרה אוטומטית על מועדים',
                    desc: 'חישוב מיידי של יעד גג 14 יום להפניה ותזכורת 48 שעות להחזרת ממצאים לאחר תור קבוע.',
                    accent: 'text-[#15803D] bg-[#F0FDF4]',
                  },
                  {
                    icon: Calendar,
                    title: 'יומן חכם ושיתוף מהיר',
                    desc: 'תצוגה שבועית/יומית לפי צבעי דחיפות, טשטוש אירועי עבר, ייצוא .ics, שיתוף וסנכרון ל-Google Calendar.',
                    accent: 'text-[#B45309] bg-[#FFFBEB]',
                  },
                  {
                    icon: Users,
                    title: 'מדרג הרשאות נקי',
                    desc: 'כל בעל תפקיד רואה ומבצע בדיוק את מה שנוגע למסגרת שלו — ללא רעש וללא חשיפת מידע מיותר.',
                    accent: 'text-[#0F766E] bg-[#F0FDFA]',
                  },
                ].map(({ icon: Icon, title, desc, accent }) => (
                  <div
                    key={title}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
                  >
                    <div
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${accent}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-3 text-base font-bold text-[#0F172A]">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#475569]">{desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SLIDE 3: Field Security / Form 102 Limitations */}
          {slide === 2 && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  מגבלות ביטחון שדה וטופס 102 (חובה)
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  המערכת מיועדת למידע <strong className="text-[#0F172A]">בלמ״ס מנהלתי בלבד</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[#15803D]/30 bg-white p-5">
                  <div className="flex items-center gap-2 text-[#15803D]">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    <h3 className="text-base font-bold">מה מותר להזין</h3>
                  </div>
                  <ul className="mt-3 space-y-2.5 text-sm text-[#0F172A]">
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#15803D]" />
                      <span>
                        מזהה אנונימי במבנה היחידתי (למשל <span className="font-mono">121-04</span>, <span className="font-mono">12H</span>).
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#15803D]" />
                      <span>אילוצי זמינות מנהלתיים (למשל ״פנוי אחרי 14:00״, ״שמירה עד 12:00״).</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#15803D]" />
                      <span>סטטוס טיפול כללי, דרגת דחיפות, תאריכי תור ויעדים.</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-[#B91C1C]/30 bg-white p-5">
                  <div className="flex items-center gap-2 text-[#B91C1C]">
                    <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    <h3 className="text-base font-bold">מה אסור להזין</h3>
                  </div>
                  <ul className="mt-3 space-y-2.5 text-sm text-[#0F172A]">
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B91C1C]" />
                      <span>שמות מלאים, מספרי אישי (מ״א), תעודת זהות או מספרי טלפון.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B91C1C]" />
                      <span>אבחנות, תרופות, סימפטומים או כל מידע רפואי חסוי.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B91C1C]" />
                      <span>מיקומים מבצעיים, סד״כ מסווג או פרטי פעילות רגישה.</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3 text-xs text-[#334155]">
                <Lock className="h-4 w-4 shrink-0 text-[#1B365D]" aria-hidden="true" />
                <span className="font-semibold text-[#0F172A]">הגנות מובנות במערכת:</span>
                <span>סריקת אזהרה לטופס 102</span>
                <span aria-hidden="true">·</span>
                <span>שדה מזהה כניסה ריק</span>
                <span aria-hidden="true">·</span>
                <span>נעילה אחרי 5 כשלים</span>
                <span aria-hidden="true">·</span>
                <span>חיבור שרת נעול בסיסמת אדמין</span>
              </div>
            </div>
          )}

          {/* SLIDE 4: Structure & ID Format */}
          {slide === 3 && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  מבנה מזהה משתמש והרשאות
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  פורמט קומפקטי וברור שמאפשר זיהוי מסגרת והרשאה ללא חשיפת שמות.
                </p>
              </div>

              <div className="rounded-xl border border-[#1B365D]/25 bg-white p-4 text-center">
                <p className="text-xs font-medium text-[#64748B]">תבנית המזהה</p>
                <div
                  dir="ltr"
                  className="mt-2 flex flex-wrap items-center justify-center gap-2 font-mono text-sm font-bold sm:text-base"
                >
                  <span className="rounded-lg bg-[#EEF2F7] px-3 py-1.5 text-[#1B365D]">
                    גדוד (1–3)
                  </span>
                  <span className="rounded-lg bg-[#EEF2F7] px-3 py-1.5 text-[#1B365D]">
                    פלוגה (1–5)
                  </span>
                  <span className="rounded-lg bg-[#EEF2F7] px-3 py-1.5 text-[#1B365D]">
                    מחלקה (1–5)
                  </span>
                  <span className="rounded-lg bg-[#1B365D] px-3 py-1.5 text-white">
                    קוד תפקיד
                  </span>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                <table className="w-full text-right text-sm">
                  <thead className="bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                    <tr>
                      <th className="px-4 py-2.5">קוד</th>
                      <th className="px-4 py-2.5">תפקיד</th>
                      <th className="px-4 py-2.5">דוגמה</th>
                      <th className="hidden px-4 py-2.5 sm:table-cell">פירוש</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {[
                      { code: 'MP', role: 'מפקד פלוגה (מ״פ)', ex: '12MP', desc: 'גדוד 1, פלוגה 2' },
                      { code: 'MM', role: 'מפקד מחלקה (מ״מ)', ex: '121MM', desc: 'גדוד 1, פלוגה 2, מחלקה 1' },
                      { code: 'C', role: 'מפקד כיתה', ex: '121C', desc: 'גדוד 1, פלוגה 2, מחלקה 1' },
                      { code: 'H', role: 'חופ״ל', ex: '12H', desc: 'חופ״ל גדוד 1, פלוגה 2' },
                      { code: 'T', role: 'משק תורנויות', ex: '12T', desc: 'חסימות זמן בלבד' },
                      { code: '-XX', role: 'חייל', ex: '121-04', desc: 'הגשה ומעקב אישי בלבד' },
                      { code: 'ייחודי', role: 'אדמין', ex: 'מזהה אישי', desc: 'שליטה מלאה + נעילת שרת' },
                    ].map((row) => (
                      <tr key={row.code}>
                        <td className="px-4 py-2 font-mono font-bold text-[#1B365D]">{row.code}</td>
                        <td className="px-4 py-2 font-medium text-[#0F172A]">{row.role}</td>
                        <td className="px-4 py-2 font-mono text-xs text-[#334155]">{row.ex}</td>
                        <td className="hidden px-4 py-2 text-xs text-[#64748B] sm:table-cell">
                          {row.desc}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SLIDE 5: ID Mapping Table & Unclassified Separation */}
          {slide === 4 && (
            <div className="mx-auto max-w-5xl space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  ניהול רשימת חיילים ולוח התאמה (הפרדה מלאה)
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  שמות מלאים, מ״א וטלפונים נשמרים <strong className="text-[#0F172A]">במחשב הסגור בלבד</strong>.
                  מספר של חייל שעזב נשאר ריק ואינו מועבר לאחר, ובסיום קורס מפיקים ארכיון ומאפסים מסגרת.
                </p>
              </div>
              <IdMappingReference compact />
            </div>
          )}

          {/* SLIDE 6: Workflow & Screen Structure */}
          {slide === 5 && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  מבנה המערכת וזרימת העבודה
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  לאחר הכניסה נפתחת אוטומטית לשונית התפקיד הרלוונטית לכל משתמש.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                {[
                  {
                    step: '1',
                    title: 'חייל',
                    screen: 'טופס חייל',
                    detail: 'מגיש בקשה (שגרה / מעקב / דחוף) ועוקב אחר הסטטוס והמועדים.',
                    border: 'border-t-[#64748B]',
                  },
                  {
                    step: '2',
                    title: 'מפקד',
                    screen: 'דשבורד מפקד',
                    detail: 'מסנן לפי מסגרת, מאשר/דוחה בקשות ומשבץ סלוט זמין.',
                    border: 'border-t-[#1B365D]',
                  },
                  {
                    step: '3',
                    title: 'חופ״ל',
                    screen: 'ניהול חופ״ל',
                    detail: 'פותח סלוטים, מעדכן הפניות 14/48 ש׳, מנהל יומן ומייצא CSV/TSV.',
                    border: 'border-t-[#0F766E]',
                  },
                  {
                    step: '4',
                    title: 'תורנויות',
                    screen: 'חסימות תורנויות',
                    detail: 'רואה חלונות חסומים בלבד ללא סיבות או פרטים רפואיים.',
                    border: 'border-t-[#B45309]',
                  },
                ].map((item, idx) => (
                  <div
                    key={item.step}
                    className={`relative rounded-xl border border-[#E2E8F0] border-t-4 bg-white p-4 ${item.border}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1B365D] font-mono text-xs font-bold text-white">
                        {item.step}
                      </span>
                      {idx < 3 && (
                        <ArrowLeft
                          className="hidden h-4 w-4 text-[#94A3B8] md:block"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <h3 className="mt-3 text-base font-bold text-[#0F172A]">{item.title}</h3>
                    <p className="text-xs font-semibold text-[#1B365D]">{item.screen}</p>
                    <p className="mt-2 text-xs leading-relaxed text-[#475569]">{item.detail}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#CBD5E1] bg-white p-4">
                <p className="text-sm font-bold text-[#0F172A]">מסך אדמין ממוקד ונקי</p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  בכניסת אדמין נפתח אוטומטית מסך <strong className="text-[#0F172A]">ניהול חופ״ל</strong>.
                  כל שאר הלשוניות מרוכזות תחת לשונית <strong className="text-[#0F172A]">ניהול ▾</strong>{' '}
                  (ניהול סיסמאות, פיקוד, תורנויות וטופס חייל) — כדי לשמור על סרגל ניווט קצר וברור.
                </p>
              </div>
            </div>
          )}

          {/* SLIDE 7: Basic Actions */}
          {slide === 6 && (
            <div className="mx-auto max-w-4xl space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  פעולות בסיסיות יומיומיות
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  בחר שלב כדי לראות תצוגה מוקדמת של המסך בנייד:
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'login-unit' as const, label: '1. התחברות למערכת' },
                  { id: 'soldier-request' as const, label: '2. הגשת בקשה (חייל)' },
                  { id: 'commander-approve' as const, label: '3. אישור ושיבוץ (מפקד)' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBasicPreview(tab.id)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                      basicPreview === tab.id
                        ? 'bg-[#1B365D] text-white'
                        : 'border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 items-center gap-5 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:grid-cols-12">
                <div className="flex justify-center sm:col-span-5">
                  <MobileThumb topicId={basicPreview} size="lg" />
                </div>
                <div className="space-y-3 sm:col-span-7">
                  {basicPreview === 'login-unit' && (
                    <>
                      <h3 className="text-base font-bold text-[#0F172A]">התחברות מאובטחת</h3>
                      <ol className="space-y-2 text-sm text-[#334155]">
                        <li>1. הזן מזהה משתמש (השדה נשאר ריק כברירת מחדל).</li>
                        <li>2. במקרה של ספק, פתח את כלי הרכבת המזהה מתחת לטופס.</li>
                        <li>3. הזן סיסמה אישית (PIN) ולחץ <strong>התחבר</strong>.</li>
                      </ol>
                    </>
                  )}
                  {basicPreview === 'soldier-request' && (
                    <>
                      <h3 className="text-base font-bold text-[#0F172A]">הגשת בקשה חדשה</h3>
                      <ol className="space-y-2 text-sm text-[#334155]">
                        <li>1. בחר סוג פנייה: <strong>שגרה</strong>, <strong>מעקב</strong> או <strong>דחוף</strong>.</li>
                        <li>2. כתוב אילוצי זמינות מנהלתיים בלבד (ללא מידע אישי/רפואי).</li>
                        <li>3. אשר התראות טופס 102 אם הופיעו ולחץ <strong>שלח בקשה</strong>.</li>
                      </ol>
                    </>
                  )}
                  {basicPreview === 'commander-approve' && (
                    <>
                      <h3 className="text-base font-bold text-[#0F172A]">אישור בקשות ושיבוץ</h3>
                      <ol className="space-y-2 text-sm text-[#334155]">
                        <li>1. סנן את התור לפי גדוד, פלוגה, מחלקה או דחיפות.</li>
                        <li>2. בחר סלוט פנוי מהרשימה (או השאר שיבוץ אוטומטי).</li>
                        <li>3. לחץ <strong>אשר ושבץ</strong> — החלון ננעל גם אצל אחראי התורנויות.</li>
                      </ol>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 8: Calendar, Urgency Colors, Sharing & Auto-Sync */}
          {slide === 7 && (
            <div className="mx-auto max-w-4xl space-y-4">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  יומן שבועי/יומי, שיתוף וסנכרון Google
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  זמין בממשקי החופ״ל, המפקדים והאדמין — תצוגה ברורה של כל הסלוטים והתורים.
                </p>
              </div>

              <div className="grid grid-cols-1 items-center gap-5 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:grid-cols-12">
                <div className="flex justify-center sm:col-span-5">
                  <MobileThumb topicId="calendar-schedule" size="lg" />
                </div>

                <div className="space-y-4 sm:col-span-7">
                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#1B365D]">מפתח צבעים לפי דחיפות</p>
                    <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                      <span className="rounded-lg border-r-4 border-r-[#15803D] bg-[#F0FDF4] px-2.5 py-1.5 text-[#166534]">
                        פנוי (ירוק)
                      </span>
                      <span className="rounded-lg border-r-4 border-r-[#1B365D] bg-[#EEF2F7] px-2.5 py-1.5 text-[#1B365D]">
                        רגילה (כחול)
                      </span>
                      <span className="rounded-lg border-r-4 border-r-[#B45309] bg-[#FFFBEB] px-2.5 py-1.5 text-[#92400E]">
                        בינונית (כתום)
                      </span>
                      <span className="rounded-lg border-r-4 border-r-[#B91C1C] bg-[#FEF2F2] px-2.5 py-1.5 text-[#991B1B]">
                        דחופה (אדום)
                      </span>
                    </div>
                  </div>

                  <ul className="space-y-2 text-sm text-[#334155]">
                    <li>• <strong>אירועי עבר:</strong> מוצגים מטושטשים ומתבהרים במעבר עכבר.</li>
                    <li>• <strong>אירוע ידני:</strong> הוספה ושיוך לגדוד/פלוגה/מחלקה או למזהה אנונימי.</li>
                    <li>• <strong>ייצוא ושיתוף:</strong> קובץ <span className="font-mono">.ics</span>, העתקה, WhatsApp ודוא״ל (בלמ״ס בלבד).</li>
                    <li>• <strong>סנכרון אוטומטי:</strong> מתג בחלון השיתוף + כפתור ״סנכרן עכשיו״ מול Google Calendar.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* SLIDE 9: Help Everywhere */}
          {slide === 8 && (
            <div className="mx-auto max-w-4xl space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] sm:text-2xl">
                  ההדרכה זמינה בכל מסך
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  לא צריך לחפש קבצים חיצוניים — ההסבר וצילום המסך נמצאים ממש ליד כל פעולה.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#EEF2F7] text-[#1B365D]">
                    <HelpCircle className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
                    כפתור המדריך בכותרת
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    במחשב מופיע סמל <span className="font-mono font-bold">?</span> בכותרת העליונה;
                    בנייד — כפתור <strong>מדריך</strong> בתוך התפריט. פותח גלריית צילומי מסך וחיפוש חי.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#F0FDF4] text-[#15803D]">
                    <span className="font-mono text-sm font-bold">?</span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
                    כפתור עזרה מקומי בכל אזור
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    בכל כרטיס וטופס (כניסה, בקשות, סלוטים, יומן, תורנויות, גיבוי ואבטחה)
                    מופיע כפתור עזרה שפותח ישירות את ההסבר של אותו מסך.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#FFFBEB] text-[#B45309]">
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
                    התאמה לפי הרשאה
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    כל משתמש רואה רק את המדריכים הרלוונטיים לו.{' '}
                    {isAdmin
                      ? 'כאדמין, יש לך גם לשונית נפרדת למדריכי אדמין, גיבוי ושרת.'
                      : 'מדריכי ניהול ושרת גלויים לחשבון אדמין בלבד.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1B365D]/25 bg-white p-4">
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">מוכנים לעבודה?</p>
                  <p className="text-xs text-[#64748B]">
                    ניתן לחזור למצגת זו, ל<strong>תסריטי המקרים</strong> ול<strong>שאלות ותשובות (FAQ)</strong>{' '}
                    בכל עת מתוך כפתור <strong>מדריך</strong>.
                  </p>
                </div>
                {onOpenGuideTopic && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGuideTopic(undefined);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-4 text-xs font-semibold text-white hover:bg-[#142A4A]"
                  >
                    <HelpCircle className="h-4 w-4" aria-hidden="true" />
                    פתח את המדריך החזותי
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Slide Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-4 py-3 sm:px-6">
          <button
            type="button"
            disabled={slide === 0}
            onClick={goPrev}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0F172A] hover:border-[#1B365D] disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
            הקודם
          </button>

          {/* Dot / Index Strip */}
          <div className="flex items-center gap-1.5" role="tablist" aria-label="בחירת שקופית">
            {SLIDE_TITLES.map((title, idx) => (
              <button
                key={title}
                type="button"
                role="tab"
                aria-selected={slide === idx}
                aria-label={`שקופית ${idx + 1}: ${title}`}
                title={title}
                onClick={() => setSlide(idx)}
                className={`h-2.5 rounded-full transition-all ${
                  slide === idx
                    ? 'w-6 bg-[#1B365D]'
                    : 'w-2.5 bg-[#CBD5E1] hover:bg-[#94A3B8]'
                }`}
              />
            ))}
          </div>

          {slide < TOTAL_SLIDES - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#1B365D] px-4 text-xs font-semibold text-white hover:bg-[#142A4A]"
            >
              הבא
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#15803D] px-4 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              סיום
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
