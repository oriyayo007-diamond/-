import { useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { loadSecurityLog, SecurityLogEntry } from '../lib/security';
import { loadDemoSecurityLog } from '../lib/demoStore';
import { formatHebrewDateTime } from '../lib/dateUtils';
import { InfoTrigger } from './HelpContext';

const SAFEGUARD_REGISTER = [
  {
    id: 'SEC-01',
    title: 'בדיקת הרשאות ומסגרת (גדוד/פלוגה/מחלקה/תפקיד) בכל פעולה',
    detail: 'בוטלה ברירת מחדל של הרשאת חופ״ל; כל שינוי מעקב, שיבוץ או ייצוא מאומת מול המשתמש ותפקידו.',
  },
  {
    id: 'SEC-02',
    title: 'הגנת נוסחאות בייצוא CSV/TSV וגיבויים',
    detail: 'תווים מסוכנים בתחילת תא מנוטרלים כדי למנוע הרצת נוסחאות בלתי רצויות ב-Excel או Google Sheets.',
  },
  {
    id: 'SEC-03',
    title: 'נעילה זמנית לאחר ניסיונות כניסה כושלים',
    detail: 'לאחר 5 כשלי כניסה רצופים הגישה ננעלת ל-60 שניות ונרשמת התרעה ביומן.',
  },
  {
    id: 'SEC-04',
    title: 'אימות שלמות קובץ גיבוי (SHA-256) לפני שחזור',
    detail: 'קבצי גיבוי שעברו שינוי, חרגו מגודל מותר או הכילו תפקידים לא מוכרים נחסמים אוטומטית.',
  },
  {
    id: 'SEC-05',
    title: 'הגבלת כתובת שרת ודוא״ל מאושרת',
    detail: 'חיבור השרת גלוי ל-Admin בלבד ומאושר רק לדומייני Google Apps Script תקניים.',
  },
  {
    id: 'SEC-06',
    title: 'מניעת שיבוץ כפול, הצפת יומנים וסיסמאות חלשות',
    detail: 'נחסם אישור חוזר של בקשה, יומן ההודעות מוגבל ל-100 רשומות והפקת סיסמאות משתמשת ב-crypto.',
  },
  {
    id: 'SEC-07',
    title: 'תזכורת סביבת ייצור',
    detail: 'מצב הדפדפן המקומי מיועד לבדיקות; בעבודה מבצעית יש לחבר שרת חי (Code.gs) ולהחליף סיסמאות ברירת מחדל.',
  },
];

function severityLabel(severity: SecurityLogEntry['severity']): {
  text: string;
  className: string;
} {
  if (severity === 'critical') return { text: 'קריטי', className: 'text-[#B91C1C] font-semibold' };
  if (severity === 'warning') return { text: 'אזהרה', className: 'text-[#B45309] font-semibold' };
  return { text: 'מידע', className: 'text-[#475569]' };
}

interface SecurityLogSectionProps {
  isDemoMode?: boolean;
}

export function SecurityLogSection({ isDemoMode = false }: SecurityLogSectionProps) {
  const readLog = () => (isDemoMode ? loadDemoSecurityLog() : loadSecurityLog());
  const [entries, setEntries] = useState<SecurityLogEntry[]>(() => readLog());

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
              <ShieldCheck className="h-4 w-4 text-[#1B365D]" aria-hidden="true" />
              <span>רישום הגנות ומניעת איומים פעילה</span>
              <InfoTrigger topicId="admin-security" label="הסבר על יומן אבטחה" />
            </h2>
          </div>
        </div>

        <div className="divide-y divide-[#F1F5F9] border-t border-[#E2E8F0]">
          {SAFEGUARD_REGISTER.map((item) => (
            <div key={item.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:gap-4">
              <span className="shrink-0 font-mono text-xs font-semibold text-[#1B365D]">
                {item.id}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#0F172A]">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              יומן אירועי אבטחה חי ({entries.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setEntries(readLog())}
            className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#1B365D]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            רענן יומן
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">זמן</th>
                <th className="py-2.5 px-3 font-medium">רמה</th>
                <th className="py-2.5 px-3 font-medium">אירוע</th>
                <th className="py-2.5 px-3 font-medium">גורם</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">פירוט</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-[#64748B]">
                    אין אירועי אבטחה רשומים עדיין.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const sev = severityLabel(entry.severity);
                  return (
                    <tr key={entry.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pl-3 pr-2 font-mono text-xs text-[#0F172A] tabular-nums">
                        {formatHebrewDateTime(entry.timestamp)}
                      </td>
                      <td className={`py-2.5 px-3 text-xs ${sev.className}`}>{sev.text}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#334155]">
                        {entry.type}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-[#0F172A]">
                        {entry.actor}
                      </td>
                      <td className="py-2.5 pr-3 pl-2 text-xs text-[#475569]">{entry.detail}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
