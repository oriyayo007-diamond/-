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
            <div className="mt-0.5 rounded border border-[#CBD5E1] px-1.5 py-0.5 font-mono text-[#0F172A]">
              G1P1M1-04
            </div>
            <div className="mt-1 text-[#64748B]">סיסמה (PIN)</div>
            <div className="mt-0.5 rounded border border-[#CBD5E1] px-1.5 py-0.5 font-mono text-[#0F172A]">
              ••••••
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
            <div className="mt-0.5 text-[#475569]">סלוט: 09:30 · G1P1M1</div>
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
              <span className="font-mono font-semibold text-[#0F172A]">G1P1M1-04</span>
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
            <div className="font-semibold text-[#0F172A]">סלוטי זמינות</div>
            <div className="mt-1 flex justify-between border-t border-[#F1F5F9] pt-1">
              <span className="font-mono">09:30–10:00</span>
              <span className="text-[#15803D]">פנוי</span>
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

    case 'duty-blocked':
      return (
        <PhoneFrame title="תורנויות" size={size}>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">סינון מסגרת</div>
            <div className="mt-1 flex gap-1">
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center">G1</span>
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center">P1</span>
              <span className="flex-1 rounded border border-[#CBD5E1] py-0.5 text-center">M1</span>
            </div>
          </div>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">חלונות חסומים בלבד</div>
            <div className="mt-1 flex justify-between border-t border-[#F1F5F9] pt-1">
              <span className="font-mono">G1P1M1-04</span>
              <span className="font-semibold text-[#B91C1C]">חסום</span>
            </div>
            <div className="mt-0.5 text-[#64748B]">ללא פרטים רפואיים</div>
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
              <span className="font-mono font-semibold">MEDIC-01</span>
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
              <span className="font-mono text-[#1B365D]">PIN_CHANGED</span>
              <span className="text-[#64748B]">תקין</span>
            </div>
          </div>
        </PhoneFrame>
      );

    case 'admin-server':
      return (
        <PhoneFrame title="חיבור שרת" size={size}>
          <div className="rounded-md bg-[#1B365D] px-1.5 py-1 text-center font-semibold text-white">
            גלוי לאדמין בלבד
          </div>
          <div className={hl}>
            <div className="font-semibold text-[#0F172A]">SCRIPT_URL מאושר</div>
            <div className="mt-1 truncate rounded border border-[#CBD5E1] px-1 py-0.5 font-mono text-[#15803D]">
              script.google.com/...
            </div>
          </div>
          <div className={card}>
            <div className="font-semibold text-[#0F172A]">Code.gs · Webhook</div>
            <div className="mt-0.5 text-[#64748B]">נעילת מקביליות + יומן</div>
          </div>
        </PhoneFrame>
      );
  }
}
