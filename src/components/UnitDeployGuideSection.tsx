import { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  RotateCcw,
  ShieldAlert,
  Square,
  BookOpen,
  Server,
} from 'lucide-react';
import { CODE_GS_REFERENCE } from '../lib/templates';
import { InfoTrigger } from './HelpContext';
import { useHelp } from './HelpContext';

const CHECKLIST_STORAGE_KEY = 'hofel_unit_deploy_checklist_v1';

interface DeployStep {
  id: string;
  title: string;
  detail: string;
  actionHint: string;
}

const DEPLOY_STEPS: DeployStep[] = [
  {
    id: 'step-account',
    title: 'בחירת חשבון Google נפרד ליחידה החדשה',
    detail:
      'התחברו לחשבון Google ייעודי של היחידה האחרת (לא החשבון של היחידה הנוכחית). כל הנתונים, הגיליונות, הגיבויים ואירועי היומן יישמרו תחת חשבון זה בלבד.',
    actionHint: 'מומלץ לפתוח פרופיל דפדפן נפרד כדי למנוע ערבוב חשבונות Google.',
  },
  {
    id: 'step-sheet',
    title: 'יצירת Google Sheet חדש וריק',
    detail:
      'בחשבון היחידה החדשה פתחו גיליון Google Sheets חדש ותנו לו שם ברור (לדוגמה: חופ״לת – יחידה ב׳ – בלמ״ס). אין צורך ליצור לשוניות ידנית — הקוד יבנה אותן אוטומטית.',
    actionHint: 'מתוך הגיליון פתחו: Extensions → Apps Script.',
  },
  {
    id: 'step-code',
    title: 'הדבקת Code.gs מותאם עם Admin חדש',
    detail:
      'הזינו בטופס למטה מזהה Admin ו-PIN ייעודיים ליחידה החדשה והעתיקו את קוד השרת המותאם. שורת האדמין הראשי מוחלפת אוטומטית כדי שלחשבון הישן לא תהיה גישה למאגר החדש.',
    actionHint: 'מחקו את תוכן Code.gs הריק, הדביקו את הקוד המועתק ושמרו (Ctrl+S).',
  },
  {
    id: 'step-init',
    title: 'הרצת אתחול ראשוני (initDatabase)',
    detail:
      'בחרו בפונקציה initDatabase בסרגל העורך ולחצו Run. אשרו את הרשאות הגישה לגיליון בפעם הראשונה בלבד.',
    actionHint: 'לוודא שנוצרו הלשוניות: users, requests, tracking, slots, audit_log.',
  },
  {
    id: 'step-deploy',
    title: 'פריסה כ-Web App והעתקת כתובת /exec',
    detail:
      'לחצו Deploy → New deployment → סוג Web app. הגדירו Execute as: Me ואת Who has access: Anyone. העתיקו את הכתובת המסתיימת ב-/exec.',
    actionHint: 'כל שינוי עתידי בקוד מחייב Deploy → Manage deployments → Edit → New version.',
  },
  {
    id: 'step-app',
    title: 'חיבור ממשק האפליקציה לשרת החדש',
    detail:
      'שכפלו את מאגר הקוד ל-GitHub של היחידה החדשה (לפריסת GitHub Pages עצמאית), או התחברו עם כתובת השרת החדשה בחלון חיבור השרת הנעול בסיסמת האדמין החדש.',
    actionHint: 'אם משכפלים Repository, עדכנו את כתובת השרת הראשית גם בקובץ ההגדרות / משתנה הסביבה VITE_SCRIPT_URL.',
  },
  {
    id: 'step-triggers',
    title: 'הפעלת גיבוי יומי, סנכרון יומן והפרדת ב״ם',
    detail:
      'ב-Apps Script → Project Settings → Script Properties הוסיפו מפתח ADMIN_BACKUP_EMAIL עם כתובת הדוא״ל של היחידה החדשה, והריצו פעם אחת את setupAutoCalendarSyncTrigger.',
    actionHint: 'הקפידו לשמור מפתח_זיהוי סגור ונפרד לכל יחידה, ולעדכן את גודל המסגרת (פלוגה יחידה / מס׳ פלוגות ומחלקות).',
  },
];

function escapeSingleQuotedJs(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function loadCheckedMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface UnitDeployGuideSectionProps {
  compact?: boolean;
  onOpenServerModal?: () => void;
}

export function UnitDeployGuideSection({
  compact = false,
  onOpenServerModal,
}: UnitDeployGuideSectionProps) {
  const { openHelp } = useHelp();
  const [checked, setChecked] = useState<Record<string, boolean>>(() => loadCheckedMap());
  const [newAdminId, setNewAdminId] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [newAdminLabel, setNewAdminLabel] = useState('אדמין ראשי · יחידה חדשה');
  const [newBackupEmail, setNewBackupEmail] = useState('');
  const [copiedKey, setCopiedKey] = useState<'code' | 'snippet' | 'checklist' | null>(null);

  const completedCount = useMemo(
    () => DEPLOY_STEPS.filter((step) => Boolean(checked[step.id])).length,
    [checked]
  );

  function toggleStep(id: string) {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function resetChecklist() {
    setChecked({});
    try {
      localStorage.removeItem(CHECKLIST_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }

  const effectiveAdminId = newAdminId.trim() || '<NEW_ADMIN_ID>';
  const effectiveAdminPin = newAdminPin.trim() || '<NEW_ADMIN_PIN>';
  const effectiveAdminLabel = newAdminLabel.trim() || 'אדמין ראשי · יחידה חדשה';
  const effectiveEmail = newBackupEmail.trim() || '<UNIT_BACKUP_EMAIL>';

  const adminRowSnippet = `usersSheet.appendRow(['${escapeSingleQuotedJs(effectiveAdminId)}', '${escapeSingleQuotedJs(effectiveAdminPin)}', 'אדמין', 'ALL', '${escapeSingleQuotedJs(effectiveAdminLabel)}', true, true, now, '']);`;

  const customizedCodeGs = useMemo(() => {
    const replaced = CODE_GS_REFERENCE.replace(
      /usersSheet\.appendRow\(\['oriyayo007'[^\n]*\);/,
      adminRowSnippet
    );
    const headerNote = [
      '// --- התקנה ליחידה נפרדת ---',
      `// Admin ID: ${effectiveAdminId}`,
      `// Script Property recommended: ADMIN_BACKUP_EMAIL = ${effectiveEmail}`,
      '// -----------------------------',
      '',
    ].join('\n');
    return headerNote + replaced;
  }, [adminRowSnippet, effectiveAdminId, effectiveEmail]);

  const checklistShareText = useMemo(() => {
    const lines = [
      'צ׳ק-ליסט התקנת חופ״לת ליחידה נפרדת (מאגר Google ו-Admin עצמאי):',
      ...DEPLOY_STEPS.map(
        (step, i) => `${checked[step.id] ? '[✓]' : '[ ]'} ${i + 1}. ${step.title}`
      ),
      '',
      `מזהה Admin חדש: ${effectiveAdminId}`,
      `Script Property לגיבוי: ADMIN_BACKUP_EMAIL = ${effectiveEmail}`,
      'בלמ״ס בלבד — אין לשתף סיסמאות או כתובות /exec בין יחידות.',
    ];
    return lines.join('\n');
  }, [checked, effectiveAdminId, effectiveEmail]);

  async function copyText(key: 'code' | 'snippet' | 'checklist', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // clipboard blocked
    }
  }

  return (
    <div className="space-y-5">
      {/* Architecture separation summary */}
      <section className="rounded-xl border border-[#E2D9C5] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#1B365D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#0F172A]">
                התקנה ליחידה נפרדת (חשבון Admin ומאגר Google נפרד)
              </h2>
              <InfoTrigger
                topicId="admin-separate-unit"
                label="הסבר על התקנה ליחידה נפרדת"
              />
            </div>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-[#475569] sm:text-sm">
              כדי שכל יחידה תחזיק מאגר עצמאי לחלוטין ללא גישה הדדית, מקימים לכל יחידה גיליון{' '}
              <span className="font-mono text-[#1B365D]">Google Sheets</span> משלה, קוד{' '}
              <span className="font-mono text-[#1B365D]">Code.gs</span> משלה וכתובת{' '}
              <span className="font-mono text-[#1B365D]">/exec</span> משלה בחשבון Google נפרד.
              חשבון ה-Admin המקורי אינו מקבל גישה למאגר החדש.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenServerModal && (
              <button
                type="button"
                onClick={onOpenServerModal}
                className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1B365D] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-[#EEF2F7]"
              >
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                חיבור שרת נוכחי
              </button>
            )}
            <button
              type="button"
              onClick={() => openHelp('id-mapping-policy', 'user')}
              className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:border-[#1B365D] hover:text-[#1B365D]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              נוהל התאמת מזהים
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-4 text-xs sm:grid-cols-3">
          <div className="border-r-2 border-r-[#1B365D] pr-3">
            <p className="font-semibold text-[#0F172A]">צד ממשק (Frontend)</p>
            <p className="mt-0.5 leading-relaxed text-[#64748B]">
              ניתן לשכפל את מאגר ה-GitHub לחשבון היחידה החדשה (GitHub Pages עצמאי) או לשתף את אותה
              כתובת אפליקציה ולהזין בכל דפדפן את כתובת ה-`/exec` של היחידה.
            </p>
          </div>
          <div className="border-r-2 border-r-[#6B4E2E] pr-3">
            <p className="font-semibold text-[#0F172A]">צד מאגר (Google Account)</p>
            <p className="mt-0.5 leading-relaxed text-[#64748B]">
              גיליון Google Sheets חדש + Apps Script חדש + כתובת `/exec` ייחודית תחת חשבון Google
              נפרד של היחידה האחרת.
            </p>
          </div>
          <div className="border-r-2 border-r-[#15803D] pr-3">
            <p className="font-semibold text-[#0F172A]">אבטחה וגיבויים</p>
            <p className="mt-0.5 leading-relaxed text-[#64748B]">
              חשבון Admin נפרד, קוד PIN נפרד, כתובת `ADMIN_BACKUP_EMAIL` נפרדת וטבלת מפתח זיהוי
              סגורה עצמאית לכל יחידה.
            </p>
          </div>
        </div>
      </section>

      {/* Customized Code.gs generator for new unit */}
      <section className="rounded-xl border border-[#E2D9C5] bg-white p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              מחולל קוד שרת (<span className="font-mono">Code.gs</span>) ליחידה החדשה
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B]">
              הערכים מוזנים רק לצורך הפקת העתק להדבקה ב-Apps Script של היחידה האחרת ואינם נשמרים
              במערכת הנוכחית.
            </p>
          </div>
        </div>

        <div className={`grid grid-cols-1 gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
          <div>
            <label htmlFor="newUnitAdminId" className="mb-1 block text-xs font-medium text-[#0F172A]">
              מזהה Admin חדש
            </label>
            <input
              id="newUnitAdminId"
              type="text"
              autoComplete="off"
              value={newAdminId}
              onChange={(e) => setNewAdminId(e.target.value)}
              placeholder="למשל: unit2-admin"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#1B365D]"
            />
          </div>
          <div>
            <label htmlFor="newUnitAdminPin" className="mb-1 block text-xs font-medium text-[#0F172A]">
              קוד PIN חדש (6+ ספרות)
            </label>
            <input
              id="newUnitAdminPin"
              type="text"
              autoComplete="off"
              value={newAdminPin}
              onChange={(e) => setNewAdminPin(e.target.value)}
              placeholder="<NEW_ADMIN_PIN>"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#1B365D]"
            />
          </div>
          <div>
            <label htmlFor="newUnitAdminLabel" className="mb-1 block text-xs font-medium text-[#0F172A]">
              תיאור תפקיד Admin
            </label>
            <input
              id="newUnitAdminLabel"
              type="text"
              value={newAdminLabel}
              onChange={(e) => setNewAdminLabel(e.target.value)}
              placeholder="אדמין ראשי · יחידה ב׳"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#1B365D]"
            />
          </div>
          <div>
            <label htmlFor="newUnitBackupEmail" className="mb-1 block text-xs font-medium text-[#0F172A]">
              דוא״ל גיבוי (לאופציונלי)
            </label>
            <input
              id="newUnitBackupEmail"
              type="email"
              value={newBackupEmail}
              onChange={(e) => setNewBackupEmail(e.target.value)}
              placeholder="unit2@example.com"
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#1B365D]"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="mb-1.5 text-[11px] font-semibold text-[#64748B]">
            שורת אתחול האדמין שתוטמע בתוך <span className="font-mono">ensureSheets()</span>:
          </p>
          <code dir="ltr" className="block break-all font-mono text-[11px] text-[#0F172A]">
            {adminRowSnippet}
          </code>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyText('code', customizedCodeGs)}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A]"
          >
            {copiedKey === 'code' ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedKey === 'code'
              ? 'קוד Code.gs המותאם הועתק'
              : 'העתק קוד Code.gs מותאם ליחידה החדשה'}
          </button>

          <button
            type="button"
            onClick={() => void copyText('snippet', adminRowSnippet)}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:border-[#1B365D]"
          >
            {copiedKey === 'snippet' ? (
              <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedKey === 'snippet' ? 'השורה הועתקה' : 'העתק שורת Admin בלבד'}
          </button>

          <button
            type="button"
            onClick={() => void copyText('checklist', checklistShareText)}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] transition-colors hover:border-[#1B365D]"
          >
            {copiedKey === 'checklist' ? (
              <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedKey === 'checklist' ? 'צ׳ק-ליסט הועתק' : 'העתק צ׳ק-ליסט לשיתוף'}
          </button>
        </div>
      </section>

      {/* Interactive 7-step setup checklist */}
      <section className="rounded-xl border border-[#E2D9C5] bg-white p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              רשימת תיוג להקמת יחידה חדשה
            </h3>
            <p className="mt-0.5 font-mono text-xs text-[#64748B] tabular-nums">
              הושלמו {completedCount} מתוך {DEPLOY_STEPS.length} שלבים (נשמר מקומית בדפדפן)
            </p>
          </div>
          {completedCount > 0 && (
            <button
              type="button"
              onClick={resetChecklist}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#475569] hover:border-[#1B365D] hover:text-[#0F172A]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              אפס סימונים
            </button>
          )}
        </div>

        <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
          {DEPLOY_STEPS.map((step, index) => {
            const isDone = Boolean(checked[step.id]);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => toggleStep(step.id)}
                className={`flex w-full items-start gap-3 py-3.5 text-right transition-colors ${
                  isDone ? 'opacity-70 hover:opacity-100' : 'hover:bg-[#F8FAFC]/80'
                }`}
              >
                <span className="mt-0.5 shrink-0 text-[#1B365D]">
                  {isDone ? (
                    <CheckSquare className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  ) : (
                    <Square className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-mono text-xs font-semibold text-[#6B4E2E] tabular-nums">
                      0{index + 1}
                    </span>
                    <span
                      className={`text-sm font-semibold ${
                        isDone ? 'text-[#475569] line-through' : 'text-[#0F172A]'
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">{step.detail}</p>
                  <p className="mt-1 text-[11px] font-medium text-[#6B4E2E]">{step.actionHint}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Isolation & security warning note */}
      <section className="flex items-start gap-3 rounded-xl border border-[#D7C7A8] bg-[#EFE8D5]/65 p-4 text-xs leading-relaxed text-[#4A351C]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#6B4E2E]" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">כללי הפרדה ואבטחת מידע (חובה)</p>
          <p>
            אין להשתמש באותה כתובת <span className="font-mono">/exec</span> או באותה סיסמת Admin
            בין יחידות נפרדות. אין להעתיק נתוני חיילים ממאגר אחד לאחר. גם במצב{' '}
            <span className="font-mono font-semibold">DEMO</span> ארגז החול מבודד לחלוטין ואינו
            מושפע מהגדרות היחידה החדשה.
          </p>
        </div>
      </section>
    </div>
  );
}
