import { useState } from 'react';
import { Check, Copy, Download, Lock, ShieldCheck } from 'lucide-react';
import { downloadTextFile } from '../lib/dateUtils';
import { sanitizeCsvCell } from '../lib/security';

interface IdMappingReferenceProps {
  compact?: boolean;
}

const TEMPLATE_HEADERS = [
  'מס׳_ברשימה',
  'שם_מלא',
  'מספר_אישי_מא',
  'טלפון',
  'מסגרת',
  'מזהה_חופל',
  'ראשי_תיבות_בקרה',
  'PIN',
];

const TEMPLATE_EXAMPLE_ROW = [
  '1',
  'ישראל ישראלי (דוגמה פיקטיבית)',
  '8000001',
  '050-0000001',
  '12',
  '12-01',
  'י.י',
  '482913',
];

const XLOOKUP_FORMULA = '=XLOOKUP(A2, מפתח_זיהוי!F:F, מפתח_זיהוי!B:B, "לא נמצא")';
const VLOOKUP_INDEX_FORMULA =
  '=IFERROR(INDEX(מפתח_זיהוי!B:B, MATCH(A2, מפתח_זיהוי!F:F, 0)), "לא נמצא")';
const VLOOKUP_CLASSIC_FORMULA =
  '=IFERROR(VLOOKUP(A2, מפתח_זיהוי!A:C, 2, FALSE), "לא נמצא")';

export function IdMappingReference({ compact = false }: IdMappingReferenceProps) {
  const [copiedKey, setCopiedKey] = useState<'xlookup' | 'index' | 'vlookup' | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  async function handleCopyFormula(
    key: 'xlookup' | 'index' | 'vlookup',
    formula: string
  ) {
    try {
      await navigator.clipboard.writeText(formula);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = formula;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey(null), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  function handleDownloadTemplate() {
    const csvLines = [
      TEMPLATE_HEADERS.map((h) => `"${sanitizeCsvCell(h)}"`).join(','),
      TEMPLATE_EXAMPLE_ROW.map((v) => `"${sanitizeCsvCell(v)}"`).join(','),
    ].join('\n');

    downloadTextFile(
      'id_mapping_template_closed_network.csv',
      '\uFEFF' + csvLines,
      'text/csv;charset=utf-8'
    );
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 3000);
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Side-by-side column separation legend + table */}
      <div className="overflow-hidden rounded-xl border border-[#CBD5E1] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 sm:px-4">
          <p className="text-xs font-bold text-[#0F172A]">
            דוגמת מבנה לוח התאמה (הפרדת עמודות בין רשת סגורה למערכת בלמ״ס)
          </p>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-amber-900">
              <Lock className="h-3 w-3" aria-hidden="true" />
              מחשב סגור בלבד (צה״לנט)
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-emerald-900">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              מערכת בלמ״ס (אפליקציית חופ״ל)
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className={`w-full min-w-[700px] border-collapse text-right ${compact ? 'text-[11px]' : 'text-xs'}`}>
            <thead>
              <tr>
                <th
                  colSpan={4}
                  className="border-b border-l border-amber-300 bg-amber-100/80 px-2.5 py-1.5 text-center font-bold text-amber-950"
                >
                  מערכת סגורה בלבד — אין להזין לאפליקציה!
                </th>
                <th
                  colSpan={4}
                  className="border-b border-emerald-300 bg-emerald-100/80 px-2.5 py-1.5 text-center font-bold text-emerald-950"
                >
                  מערכת בלמ״ס — מוזן לאפליקציית החופ״ל
                </th>
              </tr>
              <tr className="text-[11px] font-semibold">
                <th className="border-b border-[#E2E8F0] bg-amber-50 px-2.5 py-2 text-amber-950">
                  מס׳ ברשימה
                </th>
                <th className="border-b border-[#E2E8F0] bg-amber-50 px-2.5 py-2 text-amber-950">
                  שם מלא
                </th>
                <th className="border-b border-[#E2E8F0] bg-amber-50 px-2.5 py-2 text-amber-950">
                  מספר אישי (מ״א)
                </th>
                <th className="border-b border-l border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-950">
                  טלפון
                </th>
                <th className="border-b border-[#E2E8F0] bg-emerald-50 px-2.5 py-2 text-emerald-950">
                  מסגרת
                </th>
                <th className="border-b border-[#E2E8F0] bg-emerald-50 px-2.5 py-2 text-emerald-950">
                  מזהה חופ״ל
                </th>
                <th className="border-b border-[#E2E8F0] bg-emerald-50 px-2.5 py-2 text-emerald-950">
                  ראשי תיבות (בקרה)
                </th>
                <th className="border-b border-[#E2E8F0] bg-emerald-50 px-2.5 py-2 text-emerald-950">
                  PIN
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              <tr>
                <td className="bg-amber-50/35 px-2.5 py-2 font-mono text-[#0F172A]">1</td>
                <td className="bg-amber-50/35 px-2.5 py-2 font-medium text-[#0F172A]">
                  ישראל ישראלי (דוגמה)
                </td>
                <td className="bg-amber-50/35 px-2.5 py-2 font-mono text-[#334155]">8000001</td>
                <td className="border-l border-amber-200 bg-amber-50/35 px-2.5 py-2 font-mono text-[#334155]">
                  050-0000001
                </td>
                <td className="bg-emerald-50/35 px-2.5 py-2 font-mono text-[#0F172A]">12</td>
                <td className="bg-emerald-50/35 px-2.5 py-2 font-mono font-bold text-[#1B365D]">
                  12-01
                </td>
                <td className="bg-emerald-50/35 px-2.5 py-2 font-semibold text-[#0F172A]">י.י</td>
                <td className="bg-emerald-50/35 px-2.5 py-2 font-mono text-[#334155]">482913</td>
              </tr>
              <tr className="text-[#64748B]">
                <td className="bg-amber-50/20 px-2.5 py-2 font-mono">2</td>
                <td className="bg-amber-50/20 px-2.5 py-2 italic">
                  עזב קורס — נשמר ריק
                </td>
                <td className="bg-amber-50/20 px-2.5 py-2 font-mono">—</td>
                <td className="border-l border-amber-200 bg-amber-50/20 px-2.5 py-2 font-mono">—</td>
                <td className="bg-emerald-50/20 px-2.5 py-2 font-mono">12</td>
                <td className="bg-emerald-50/20 px-2.5 py-2 font-mono">12-02 (לא להעביר!)</td>
                <td className="bg-emerald-50/20 px-2.5 py-2">—</td>
                <td className="bg-emerald-50/20 px-2.5 py-2">מושבת</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Excel cross-reference formulas + CSV template button */}
      <div
        className={`grid grid-cols-1 gap-3 ${
          compact ? 'lg:grid-cols-12' : 'md:grid-cols-12'
        }`}
      >
        <div
          className={`space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-3.5 ${
            compact ? 'lg:col-span-8' : 'md:col-span-8'
          }`}
        >
          <p className="text-xs font-bold text-[#1B365D]">
            נוסחאות Excel מוכנות להצלבה במחשב הסגור (מול גיליון ״מפתח_זיהוי״)
          </p>
          <p className="text-[11px] text-[#475569]">
            הנחה: תא <span className="font-mono font-semibold">A2</span> בדוח סוף היום של החופ״ל מכיל{' '}
            <span className="font-mono">מזהה_חייל</span> (למשל <span className="font-mono">12-01</span>),
            ובגיליון <span className="font-mono">מפתח_זיהוי</span> עמודה <span className="font-mono">B</span>{' '}
            היא שם מלא ועמודה <span className="font-mono">F</span> היא מזהה חופ״ל.
          </p>

          <div className="space-y-2">
            {/* XLOOKUP */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold text-[#64748B]">
                  Excel חדש (מומלץ — XLOOKUP)
                </span>
                <code
                  dir="ltr"
                  className="block overflow-x-auto whitespace-nowrap font-mono text-[11px] text-[#0F172A]"
                >
                  {XLOOKUP_FORMULA}
                </code>
              </div>
              <button
                type="button"
                onClick={() => handleCopyFormula('xlookup', XLOOKUP_FORMULA)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11px] font-semibold text-[#1B365D] hover:border-[#1B365D]"
              >
                {copiedKey === 'xlookup' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                    הועתק
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    העתק
                  </>
                )}
              </button>
            </div>

            {/* INDEX/MATCH (works in all Excel versions for template order) */}
            {!compact && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5">
                <div className="min-w-0 flex-1">
                  <span className="block text-[10px] font-semibold text-[#64748B]">
                    כל גרסאות Excel (INDEX/MATCH — תואם לסדר העמודות בתבנית)
                  </span>
                  <code
                    dir="ltr"
                    className="block overflow-x-auto whitespace-nowrap font-mono text-[11px] text-[#0F172A]"
                  >
                    {VLOOKUP_INDEX_FORMULA}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyFormula('index', VLOOKUP_INDEX_FORMULA)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11px] font-semibold text-[#1B365D] hover:border-[#1B365D]"
                >
                  {copiedKey === 'index' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      הועתק
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      העתק
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Classic VLOOKUP */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <span className="block text-[10px] font-semibold text-[#64748B]">
                  VLOOKUP קלאסי (כאשר מזהה חופ״ל בעמודה A ושם מלא בעמודה B)
                </span>
                <code
                  dir="ltr"
                  className="block overflow-x-auto whitespace-nowrap font-mono text-[11px] text-[#0F172A]"
                >
                  {VLOOKUP_CLASSIC_FORMULA}
                </code>
              </div>
              <button
                type="button"
                onClick={() => handleCopyFormula('vlookup', VLOOKUP_CLASSIC_FORMULA)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 text-[11px] font-semibold text-[#1B365D] hover:border-[#1B365D]"
              >
                {copiedKey === 'vlookup' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                    הועתק
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    העתק
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Download CSV template */}
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border border-[#1B365D]/25 bg-white p-3.5 ${
            compact ? 'lg:col-span-4' : 'md:col-span-4'
          }`}
        >
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#0F172A]">
              תבנית קובץ למחשב הסגור
            </p>
            <p className="text-[11px] leading-relaxed text-[#475569]">
              קובץ CSV בקידוד UTF-8 עם BOM לעברית תקינה ב-Excel, הכולל שורת כותרות ושורת
              דוגמה פיקטיבית אחת בלבד.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              downloaded
                ? 'bg-[#15803D] text-white'
                : 'bg-[#1B365D] text-white hover:bg-[#142A4A]'
            }`}
          >
            {downloaded ? (
              <>
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                התבנית הורדה בהצלחה
              </>
            ) : (
              <>
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                הורד תבנית CSV ריקה ללוח התאמה (לשימוש במחשב הסגור)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
