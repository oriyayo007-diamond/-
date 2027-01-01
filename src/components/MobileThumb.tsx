import { HelpTopicId } from '../data/helpTopics';

interface MobileThumbProps {
  topicId: HelpTopicId;
  size?: 'sm' | 'lg';
}

function PhoneFrame({
  title,
  size = 'sm',
  children,
}: {
  title: string;
  size?: 'sm' | 'lg';
  children: React.ReactNode;
}) {
  const isLg = size === 'lg';
  return (
    <div
      className={`mx-auto flex flex-col overflow-hidden rounded-[22px] border-[3px] border-[#1E293B] bg-[#F5F6F8] shadow-sm ${
        isLg ? 'w-full max-w-[230px]' : 'w-full max-w-[138px]'
      }`}
    >
      {/* Top phone notch */}
      <div className="flex items-center justify-center bg-[#1E293B] py-1">
        <span className={`rounded-full bg-[#475569] ${isLg ? 'h-1 w-10' : 'h-1 w-7'}`} />
      </div>

      {/* App mini header */}
      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-2 py-1.5">
        <div className="flex items-center gap-1">
          <img
            src="./logo-emblem.png"
            alt=""
            className={`rounded-full object-cover ${isLg ? 'h-4 w-4' : 'h-3 w-3'}`}
          />
          <span
            className={`truncate font-bold text-[#1B365D] ${
              isLg ? 'text-[9px]' : 'text-[7px]'
            }`}
          >
            {title}
          </span>
        </div>
        <span
          className={`rounded border border-[#CBD5E1] px-1 text-[#475569] ${
            isLg ? 'text-[7px]' : 'text-[5.5px]'
          }`}
        >
          תפריט
        </span>
      </div>

      {/* Screen body */}
      <div
        className={`flex flex-1 flex-col gap-1.5 bg-[#F5F6F8] text-right ${
          isLg ? 'min-h-[250px] p-2.5 text-[8.5px]' : 'min-h-[152px] p-1.5 text-[6px]'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

export function MobileThumb({ topicId, size = 'sm' }: MobileThumbProps) {
  const isLg = size === 'lg';
  const card = 'rounded-lg border border-[#E2E8F0] bg-white p-1.5';
  const hl = 'rounded-lg border-2 border-[#1B365D] bg-white p-1.5';

  switch (topicId) {
    case 'login-unit':
      return (
        <PhoneFrame title="חופ״לת" size={size}>
          <div className="flex flex-col items-center gap-1 rounded-lg bg-[#F7F3E6] py-2">
            <img
              src="./logo-emblem.png"
              alt=""
              className={isLg ? 'h-10 w-10 rounded-full' : 'h-6 w-6 rounded-full'}
            />
            <span className="font-bold text-[#1B365D]">כניסה למערכת</span>
          </div>
          <div className={hl}>
            <div className="text-[#64748B]">מזהה משתמש</div>
            <div className="mt-0.5 h-3.5 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-1.5" />
            <div className="mt-1 text-[#64748B]">סיסמה (PIN)</div>
            <div className="mt-0.5 rounded border border-[#CBD5E1] px-1.5 py-0.5 font-mono text-[#0F172A]">
              ••••••
            </div>
          </div>
          <div className={card}>
            <div className="text-[#64748B]">הרכבת מזהה (אופציונלי)</div>
            <div className="mt-0.5 font-mono font-semibold text-[#1B365D]">
              12MP · 121MM · 12H
            </div>
          </div>
          <div className="rounded-md bg-[#1B365D] py-1 text-center font-semibold text-white">
            התחבר
          </div>
        </PhoneFrame>
      );

    case 'install-pwa':
      return (
        <PhoneFrame title="חופ״לת" size={size}>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">מסך הבית בנייד</div>
            <div className="mt-1.5 grid grid-cols-3 gap-1 text-center">
              <div className="h-5 rounded bg-[#E2E8F0]" />
              <div className="flex flex-col items-center rounded border-2 border-[#1B365D] bg-[#F7F3E6] py-0.5">
                <img
                  src="./logo-emblem.png"
                  alt=""
                  className={isLg ? 'h-5 w-5 rounded-full' : 'h-3.5 w-3.5 rounded-full'}
                />
                <span className="font-bold text-[#1B365D]">חופ״לת</span>
              </div>
              <div className="h-5 rounded bg-[#E2E8F0]" />
            </div>
          </div>
          <div className={hl}>
            <div className="font-semibold text-[#1B365D]">הוסף למסך הבית</div>
            <div className="mt-0.5 text-[#64748B]">1. שיתוף (iOS) / תפריט</div>
            <div className="text-[#64748B]">2. התקן אפליקציה</div>
          </div>
          <div className="rounded-md border border-[#1B365D] bg-white py-1 text-center font-semibold text-[#1B365D]">
            העתק קישור התקנה
          </div>
        </PhoneFrame>
      );

    case 'soldier-request':
      return (
        <PhoneFrame title="טופס חייל" size={size}>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">הגשת בקשה חדשה</div>
            <div className="mt-1 flex gap-1">
              <span className="flex-1 rounded bg-[#1B365D] py-0.5 text-center text-white">
                שגרה
              </span>
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center text-[#475569]">
                מעקב
              </span>
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center text-[#B91C1C]">
                דחוף
              </span>
            </div>
            <div className="mt-1 rounded border border-[#CBD5E1] px-1 py-1 text-[#64748B]">
              פנוי אחרי 14:00
            </div>
          </div>
          <div className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-1 text-amber-900">
            בדיקת בלמ״ס / טופס 102
          </div>
          <div className="rounded-md bg-[#1B365D] py-1 text-center font-semibold text-white">
            שלח בקשה
          </div>
        </PhoneFrame>
      );

    case 'soldier-tracking':
      return (
        <PhoneFrame title="טופס חייל" size={size}>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">הבקשות והתורים שלי</div>
            <div className="mt-1 flex items-center justify-between border-t border-[#F1F5F9] pt-1">
              <span className="font-mono text-[#0F172A]">REQ-1042</span>
              <span className="font-semibold text-[#15803D]">אושר</span>
            </div>
            <div className="mt-0.5 text-[#475569]">סלוט: 09:30 · 121</div>
          </div>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">מעקב והפניות</div>
            <div className="mt-1 flex items-center justify-between border-t border-[#F1F5F9] pt-1">
              <span>יעד 14 יום</span>
              <span className="font-semibold text-[#B45309]">נותרו 6 ימים</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between">
              <span>ממצאים 48 ש׳</span>
              <span className="font-semibold text-[#1B365D]">נעול</span>
            </div>
          </div>
        </PhoneFrame>
      );

    case 'commander-approve':
      return (
        <PhoneFrame title="דשבורד מפקד" size={size}>
          <div className="grid grid-cols-2 gap-1">
            <div className={card}>
              <div className="text-[#64748B]">ממתינות</div>
              <div className="font-bold text-[#B45309]">3</div>
            </div>
            <div className={card}>
              <div className="text-[#64748B]">סלוטים</div>
              <div className="font-bold text-[#15803D]">4</div>
            </div>
          </div>
          <div className={hl}>
            <div className="flex justify-between">
              <span className="font-mono font-semibold text-[#0F172A]">121-04</span>
              <span className="text-[#B91C1C]">דחוף</span>
            </div>
            <div className="mt-1 rounded border border-[#CBD5E1] px-1 py-0.5 text-[#475569]">
              בחר סלוט: 10:00
            </div>
            <div className="mt-1 flex gap-1">
              <span className="flex-1 rounded bg-[#15803D] py-0.5 text-center font-semibold text-white">
                אשר
              </span>
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center text-[#B91C1C]">
                דחה
              </span>
            </div>
          </div>
        </PhoneFrame>
      );

    case 'medic-slots':
      return (
        <PhoneFrame title="ניהול חופ״ל" size={size}>
          <div className={card}>
            <div className="flex justify-between font-semibold text-[#0F172A]">
              <span>סלוטי זמינות</span>
              <span className="font-mono text-[#1B365D]">12H</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-[#F1F5F9] pt-1">
              <span className="font-mono">09:30–10:00</span>
              <span className="font-semibold text-[#15803D]">פנוי</span>
            </div>
          </div>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">מעקב והפניות</div>
            <div className="mt-1 flex justify-between">
              <span className="text-[#64748B]">יעד 14 יום</span>
              <span className="font-semibold text-[#B45309]">מחושב</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">ממצאים 48 ש׳</span>
              <span className="font-semibold text-[#1B365D]">אוטומטי</span>
            </div>
          </div>
          <div className="flex gap-1">
            <span className="flex-1 rounded border border-[#1B365D] bg-white py-0.5 text-center font-semibold text-[#1B365D]">
              CSV
            </span>
            <span className="flex-1 rounded border border-[#1B365D] bg-white py-0.5 text-center font-semibold text-[#1B365D]">
              TSV
            </span>
            <span className="flex-1 rounded bg-[#1B365D] py-0.5 text-center font-semibold text-white">
              COPY
            </span>
          </div>
        </PhoneFrame>
      );

    case 'calendar-schedule':
      return (
        <PhoneFrame title="יומן שבועי / יומי" size={size}>
          <div className="flex items-center justify-between gap-1">
            <span className="rounded bg-[#0F766E] px-1.5 py-0.5 font-semibold text-white">
              + ידני
            </span>
            <span className="rounded border border-[#1B365D] bg-white px-1.5 py-0.5 font-semibold text-[#1B365D]">
              שיתוף
            </span>
            <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[#0F172A]">שבוע</span>
          </div>
          <div className={hl}>
            <div className="flex items-center justify-between rounded border-r-2 border-r-[#15803D] bg-[#F0FDF4] px-1 py-0.5">
              <span className="font-mono text-[#15803D]">09:30</span>
              <span className="text-[#166534]">פנוי</span>
            </div>
            <div className="mt-1 flex items-center justify-between rounded border-r-2 border-r-[#B91C1C] bg-[#FEF2F2] px-1 py-0.5">
              <span className="font-mono text-[#B91C1C]">10:30</span>
              <span className="font-semibold text-[#991B1B]">דחופה</span>
            </div>
            <div className="mt-1 flex items-center justify-between rounded border-r-2 border-r-[#B45309] bg-[#FFFBEB] px-1 py-0.5">
              <span className="font-mono text-[#B45309]">12:00</span>
              <span className="text-[#92400E]">בינונית</span>
            </div>
            <div className="mt-1 flex items-center justify-between rounded border-r-2 border-r-[#1B365D] bg-[#EEF2F7] px-1 py-0.5 opacity-45 grayscale">
              <span className="font-mono text-[#1B365D]">08:00</span>
              <span>עבר (מטושטש)</span>
            </div>
          </div>
          <div className={card}>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#0F172A]">✓ סנכרון Google</span>
              <span className="font-semibold text-[#15803D]">אוטומטי</span>
            </div>
            <div className="mt-0.5 text-[#64748B]">WhatsApp · דוא״ל · .ics</div>
          </div>
        </PhoneFrame>
      );

    case 'duty-blocked':
      return (
        <PhoneFrame title="תורנויות" size={size}>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">סינון מסגרת</div>
            <div className="mt-1 flex gap-1">
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center">ג׳ 1</span>
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center">פ׳ 2</span>
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center">מ׳ 1</span>
            </div>
          </div>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">חלונות חסומים בלבד</div>
            <div className="mt-1 flex justify-between border-t border-[#F1F5F9] pt-1">
              <span className="font-mono">121-04</span>
              <span className="font-semibold text-[#B91C1C]">חסום</span>
            </div>
            <div className="mt-0.5 text-[#64748B]">ללא פרטים רפואיים</div>
          </div>
        </PhoneFrame>
      );

    case 'id-mapping-policy':
      return (
        <PhoneFrame title="הפרדת מידע" size={size}>
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-1.5">
            <div className="font-bold text-amber-950">מחשב סגור בלבד</div>
            <div className="mt-0.5 text-amber-900">שם מלא · מ״א · טלפון</div>
          </div>
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-1.5">
            <div className="font-bold text-emerald-950">מערכת בלמ״ס</div>
            <div className="mt-0.5 font-mono font-semibold text-[#1B365D]">
              12 · 12-01 · י.י · PIN
            </div>
          </div>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">מספור קבוע + סוף קורס</div>
            <div className="mt-0.5 text-[#475569]">12-02 עזב → לא להעביר!</div>
            <div className="mt-0.5 font-mono text-[#1B365D]">XLOOKUP · תבנית CSV</div>
          </div>
        </PhoneFrame>
      );

    case 'admin-nav':
      return (
        <PhoneFrame title="תפריט אדמין" size={size}>
          <div className={card}>
            <div className="flex items-center justify-between font-semibold text-[#1B365D]">
              <span>ניהול חופ״ל</span>
              <span className="rounded bg-[#1B365D] px-1 py-0.5 text-white">ברירת מחדל</span>
            </div>
          </div>
          <div className={hl}>
            <div className="flex items-center justify-between font-semibold text-[#1B365D]">
              <span>ניהול</span>
              <span>▾</span>
            </div>
            <div className="mt-1 space-y-0.5 border-r-2 border-[#E2E8F0] pr-1.5 text-[#334155]">
              <div className="rounded bg-[#EEF2F7] px-1 py-0.5 font-semibold text-[#1B365D]">
                ניהול סיסמאות
              </div>
              <div className="px-1 py-0.5">פיקוד</div>
              <div className="px-1 py-0.5">תורנויות</div>
              <div className="px-1 py-0.5">טופס חייל</div>
            </div>
          </div>
        </PhoneFrame>
      );

    case 'admin-users':
      return (
        <PhoneFrame title="ניהול סיסמאות" size={size}>
          <div className="flex gap-1 rounded bg-[#E2E8F0] p-0.5 text-center">
            <span className="flex-1 rounded bg-white py-0.5 font-semibold text-[#0F172A]">
              משתמשים
            </span>
            <span className="flex-1 py-0.5 text-[#64748B]">גיבוי</span>
            <span className="flex-1 py-0.5 text-[#64748B]">אבטחה</span>
          </div>
          <div className={hl}>
            <div className="flex justify-between">
              <span className="font-mono font-semibold">12H</span>
              <span className="text-[#15803D]">פעיל</span>
            </div>
            <div className="mt-1 flex items-center gap-1">
              <span className="flex-1 rounded border border-[#CBD5E1] px-1 py-0.5 font-mono">
                ••••••
              </span>
              <span className="rounded bg-[#1B365D] px-1.5 py-0.5 font-semibold text-white">
                עדכן
              </span>
            </div>
          </div>
          <div className={card}>
            <div className="font-mono font-semibold text-[#1B365D]">oriyayo007</div>
            <div className="text-[#64748B]">אדמין · מוגן ממחיקה</div>
          </div>
        </PhoneFrame>
      );

    case 'admin-backup':
      return (
        <PhoneFrame title="גיבוי יומי" size={size}>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">הגדרות גיבוי</div>
            <div className="mt-1 rounded border border-[#CBD5E1] px-1 py-0.5 font-mono text-[#475569]">
              admin@unit.il
            </div>
            <div className="mt-1 text-[#15803D]">✓ כפילות JSON + CSV</div>
            <div className="text-[#475569]">✓ חתימת SHA-256</div>
          </div>
          <div className="rounded-md bg-[#15803D] py-1 text-center font-semibold text-white">
            בצע גיבוי עכשיו
          </div>
          <div className="rounded-md border border-[#1B365D] bg-white py-1 text-center font-semibold text-[#1B365D]">
            שחזר מקובץ JSON
          </div>
        </PhoneFrame>
      );

    case 'admin-security':
      return (
        <PhoneFrame title="יומן אבטחה" size={size}>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">הגנות פעילות</div>
            <div className="mt-0.5 text-[#15803D]">✓ נעילה אחרי 5 כשלים</div>
            <div className="text-[#15803D]">✓ סינון נוסחאות CSV</div>
            <div className="text-[#15803D]">✓ בדיקת הרשאות קשיחה</div>
          </div>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">אירועים אחרונים</div>
            <div className="mt-0.5 flex justify-between border-t border-[#F1F5F9] pt-0.5">
              <span className="font-mono text-[#B91C1C]">LOCKED</span>
              <span className="text-[#64748B]">60 ש׳</span>
            </div>
            <div className="flex justify-between">
              <span className="font-mono text-[#B91C1C]">ACCESS_DENIED</span>
              <span className="text-[#64748B]">שרת נעול</span>
            </div>
            <div className="flex justify-between">
              <span className="font-mono text-[#1B365D]">PIN_CHANGED</span>
              <span className="text-[#64748B]">תקין</span>
            </div>
          </div>
        </PhoneFrame>
      );

    case 'admin-server':
      return (
        <PhoneFrame title="חיבור שרת 🔒" size={size}>
          <div className="rounded-md bg-[#1B365D] px-1.5 py-1 text-center font-semibold text-white">
            🔒 נעול בסיסמת אדמין
          </div>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">הזן סיסמת כניסה (PIN)</div>
            <div className="mt-1 rounded border border-[#CBD5E1] px-1.5 py-0.5 font-mono text-[#475569]">
              ••••••
            </div>
          </div>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">Code.gs · סנכרון יומן</div>
            <div className="mt-0.5 font-mono text-[#15803D]">syncCalendar · Trigger</div>
          </div>
        </PhoneFrame>
      );

    case 'admin-separate-unit':
      return (
        <PhoneFrame title="יחידה נפרדת" size={size}>
          <div className={hl}>
            <div className="font-semibold text-[#1B365D]">חשבון Google חדש</div>
            <div className="mt-0.5 text-[#475569]">Google Sheet + Apps Script נפרד</div>
            <div className="mt-1 rounded bg-[#EFE8D5] px-1 py-0.5 font-mono text-[#543D22]">
              Admin חדש · /exec עצמאי
            </div>
          </div>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">צ׳ק-ליסט הקמה</div>
            <div className="mt-0.5 text-[#15803D]">✓ initDatabase</div>
            <div className="text-[#475569]">✓ Deploy Web App</div>
            <div className="text-[#475569]">✓ ADMIN_BACKUP_EMAIL</div>
          </div>
        </PhoneFrame>
      );
  }
}
