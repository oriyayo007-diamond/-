import {
  AvailabilitySlot,
  AuthSession,
  BackupHistoryEntry,
  BackupSettings,
  BackupSnapshot,
  BlockedDutyRecord,
  DashboardData,
  DemoRoleOptionId,
  ExportFormat,
  InputChannel,
  ManagedUser,
  RequestRecord,
  RequestType,
  TrackingRecord,
  TreatmentStatus,
  UnitResetResult,
  UnitSoldierResetAction,
  UrgencyLevel,
  UserRole,
  WebhookEvent,
} from '../types';
import { computeDeadlines, formatHebrewDateTime } from './dateUtils';
import {
  generateSecurePin,
  isSafeIdentifier,
  isValidDateYMD,
  isValidInitials,
  isValidRole,
  isValidTimeHM,
  sanitizeCsvCell,
  sanitizeInitials,
  sanitizePlainText,
  SecurityLogEntry,
} from './security';
import { DEFAULT_BACKUP_SETTINGS, getTodayKey } from './backup';

const DEMO_STORE_KEY = 'hofel_demo_store_v1';
const DEMO_BACKUP_SETTINGS_KEY = 'hofel_demo_backup_settings_v1';
const DEMO_BACKUP_HISTORY_KEY = 'hofel_demo_backup_history_v1';
const DEMO_SECURITY_LOG_KEY = 'hofel_demo_security_log_v1';
const DEMO_SESSION_TOKEN = 'demo-sandbox-session';
const MAX_DEMO_WEBHOOK = 80;
const MAX_DEMO_SECURITY_LOG = 100;
const MAX_DEMO_BACKUP_HISTORY = 10;

const ALLOWED_REQUEST_TYPES: RequestType[] = ['שגרה', 'מעקב', 'דחוף'];
const ALLOWED_CHANNELS: InputChannel[] = ['WebForm', 'WhatsApp', 'ידני'];
const ALLOWED_TREATMENT_STATUSES: TreatmentStatus[] = [
  'סגור',
  'מעקב_חופל',
  'רופא_יחידה',
  'הפניה_חיצונית',
];
const ALLOWED_URGENCIES: UrgencyLevel[] = ['רגילה', 'בינונית', 'דחופה'];

export interface DemoRoleOption {
  id: DemoRoleOptionId;
  userId: string;
  role: UserRole;
  title: string;
  subtitle: string;
  unitCode: string;
  initials: string;
}

export const DEMO_ROLE_OPTIONS: DemoRoleOption[] = [
  {
    id: 'soldier',
    userId: '21-04',
    role: 'חייל',
    title: 'חייל',
    subtitle: 'פתיחת בקשה ומעקב תורים אישי',
    unitCode: '21',
    initials: 'י.כ',
  },
  {
    id: 'squad',
    userId: '21C',
    role: 'מפקד_ישיר',
    title: 'מפקד כיתה',
    subtitle: 'אישור ושיבוץ חיילים במחלקה 1',
    unitCode: '21',
    initials: 'ר.ב',
  },
  {
    id: 'platoon',
    userId: '21MM',
    role: 'ממ',
    title: 'מ״מ',
    subtitle: 'מעקב ואישור בקשות מחלקה 1',
    unitCode: '21',
    initials: 'נ.ש',
  },
  {
    id: 'company',
    userId: '2MP',
    role: 'מפ',
    title: 'מ״פ',
    subtitle: 'תמונת מצב לכלל מחלקות פלוגה 2',
    unitCode: '2',
    initials: 'א.מ',
  },
  {
    id: 'medic',
    userId: '2H',
    role: 'חופל',
    title: 'חופ״ל',
    subtitle: 'ניהול סלוטים, מעקב 14 יום/48 ש׳, תזכורות ויומן',
    unitCode: '2',
    initials: 'ד.ל',
  },
  {
    id: 'duty',
    userId: '2T',
    role: 'אחראי_תורנויות',
    title: 'משק תורנויות',
    subtitle: 'צפייה בחלונות חסומים בלבד (ללא פרטים נוספים)',
    unitCode: '2',
    initials: 'ת.ג',
  },
  {
    id: 'admin',
    userId: 'demo-admin',
    role: 'אדמין',
    title: 'אדמין (מלא)',
    subtitle: 'משתמשים, מבנה יחידה, גיבוי, אבטחה והתקנה ליחידה נפרדת',
    unitCode: 'ALL',
    initials: 'מ.י',
  },
];

interface DemoStore {
  users: ManagedUser[];
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots: AvailabilitySlot[];
  webhookLog: WebhookEvent[];
}

function isoOffsetDays(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateYMD(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function normalizeKey(id: string): string {
  return String(id || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
}

/** Extracts company & platoon digits from battalion-free demo IDs (e.g. 21-04 -> "21", 2MP -> "2"). */
function extractDemoPrefix(id: string): string {
  const clean = String(id || '').trim().toUpperCase();
  if (!clean || clean === 'ALL') return '';
  const match = clean.match(/^([1-5])([1-5])?(?:[-A-Z].*)?$/);
  if (!match) return '';
  return `${match[1]}${match[2] || ''}`;
}

function isWithinDemoScope(
  viewerId: string,
  targetSoldierId: string,
  viewerRole: UserRole,
  viewerUnitCode?: string
): boolean {
  if (viewerRole === 'אדמין') return true;
  if (viewerUnitCode && viewerUnitCode.toUpperCase() === 'ALL') return true;
  if (normalizeKey(viewerId) === normalizeKey(targetSoldierId)) return true;
  if (viewerRole === 'חייל') return false;

  const vPrefix = extractDemoPrefix(viewerUnitCode || viewerId);
  const tPrefix = extractDemoPrefix(targetSoldierId);
  if (!vPrefix || !tPrefix) return normalizeKey(viewerId) === normalizeKey(targetSoldierId);

  if (viewerRole === 'חופל' || viewerRole === 'אחראי_תורנויות' || viewerRole === 'מפ') {
    return tPrefix.startsWith(vPrefix.slice(0, 1));
  }
  return tPrefix.startsWith(vPrefix);
}

function matchesDemoResetScope(candidate: string, unitCode: string): boolean {
  const tPrefix = extractDemoPrefix(unitCode);
  const cPrefix = extractDemoPrefix(candidate);
  if (!tPrefix || !cPrefix) return false;
  return cPrefix === tPrefix || cPrefix.startsWith(tPrefix);
}

function createInitialDemoUsers(): ManagedUser[] {
  const now = new Date().toISOString();
  return [
    {
      userId: 'demo-admin',
      pin: DEMO_SESSION_TOKEN,
      role: 'אדמין',
      unitCode: 'ALL',
      label: 'אדמין הדגמה (ארגז חול מבודד)',
      initials: 'מ.י',
      active: true,
      isProtected: true,
      updatedAt: now,
    },
    {
      userId: '2H',
      pin: '5501',
      role: 'חופל',
      unitCode: '2',
      label: 'חופ״ל · פלוגה 2',
      initials: 'ד.ל',
      active: true,
      updatedAt: now,
    },
    {
      userId: '1H',
      pin: '5502',
      role: 'חופל',
      unitCode: '1',
      label: 'חופ״ל · פלוגה 1',
      initials: 'ע.ר',
      active: true,
      updatedAt: now,
    },
    {
      userId: '2MP',
      pin: '4401',
      role: 'מפ',
      unitCode: '2',
      label: 'מ״פ · פלוגה 2',
      initials: 'א.מ',
      active: true,
      updatedAt: now,
    },
    {
      userId: '21MM',
      pin: '3301',
      role: 'ממ',
      unitCode: '21',
      label: 'מ״מ · פלוגה 2, מחלקה 1',
      initials: 'נ.ש',
      active: true,
      updatedAt: now,
    },
    {
      userId: '21C',
      pin: '2201',
      role: 'מפקד_ישיר',
      unitCode: '21',
      label: 'מפקד כיתה · פלוגה 2, מחלקה 1',
      initials: 'ר.ב',
      active: true,
      updatedAt: now,
    },
    {
      userId: '2T',
      pin: '6601',
      role: 'אחראי_תורנויות',
      unitCode: '2',
      label: 'משק תורנויות · פלוגה 2',
      initials: 'ת.ג',
      active: true,
      updatedAt: now,
    },
    {
      userId: '21-04',
      pin: '1104',
      role: 'חייל',
      unitCode: '21',
      label: 'חייל · 21-04',
      initials: 'י.כ',
      active: true,
      updatedAt: now,
    },
    {
      userId: '21-07',
      pin: '1107',
      role: 'חייל',
      unitCode: '21',
      label: 'חייל · 21-07',
      initials: 'ש.ד',
      active: true,
      updatedAt: now,
    },
    {
      userId: '22-03',
      pin: '1203',
      role: 'חייל',
      unitCode: '22',
      label: 'חייל · 22-03',
      initials: 'ג.פ',
      active: true,
      updatedAt: now,
    },
    {
      userId: '22-09',
      pin: '1209',
      role: 'חייל',
      unitCode: '22',
      label: 'חייל · 22-09',
      initials: 'ה.ז',
      active: true,
      updatedAt: now,
    },
    {
      userId: '11-02',
      pin: '1102',
      role: 'חייל',
      unitCode: '11',
      label: 'חייל · 11-02',
      initials: 'ל.א',
      active: false,
      updatedAt: now,
    },
  ];
}

function createInitialDemoStore(): DemoStore {
  return {
    users: createInitialDemoUsers(),
    requests: [
      {
        מזהה_בקשה: 'DEMO-101',
        מזהה_חייל: '21-04',
        תאריך_בקשה: isoOffsetDays(0, 8, 10),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'פנוי אחרי השעה 13:00',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'DEMO-102',
        מזהה_חייל: '21-07',
        תאריך_בקשה: isoOffsetDays(0, 7, 35),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'דחוף',
        אילוצי_זמינות: 'ללא שמירה עד 12:30 — נדרש שיבוץ מוקדם',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'DEMO-103',
        מזהה_חייל: '22-09',
        תאריך_בקשה: isoOffsetDays(-1, 15, 45),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'זמין בשעות הבוקר',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-01 (${dateYMD(0)} 09:30)`,
      },
      {
        מזהה_בקשה: 'DEMO-104',
        מזהה_חייל: '22-03',
        תאריך_בקשה: isoOffsetDays(0, 9, 20),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'לא בזמן אימון פלוגתי (08:00–11:00)',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'DEMO-105',
        מזהה_חייל: '21-04',
        תאריך_בקשה: isoOffsetDays(-2, 11, 0),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'פנוי יום ב׳ בצהריים',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-02 (${dateYMD(1)} 10:00)`,
      },
      {
        מזהה_בקשה: 'DEMO-106',
        מזהה_חייל: '22-03',
        תאריך_בקשה: isoOffsetDays(-3, 13, 15),
        ערוץ_קלט: 'ידני',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'התנגש עם תורנות מטבח',
        סטטוס_אישור_מפקד: 'נדחה',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'DEMO-107',
        מזהה_חייל: '12-05',
        תאריך_בקשה: isoOffsetDays(0, 10, 5),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'זמין החל מ-15:00',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
    ],
    tracking: [
      {
        מזהה_חייל: '21-04',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(2, 11, 30),
        דרגת_דחיפות: 'בינונית',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(4, 11, 30),
        הערה_מנהלתית: 'נדרשת הסעה הלוך-חזור (מועד נעול)',
        עודכן_לאחרונה: isoOffsetDays(-1, 14, 0),
      },
      {
        מזהה_חייל: '22-09',
        סטטוס_טיפול: 'מעקב_חופל',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'רגילה',
        יעד_גג_14_יום: isoOffsetDays(1, 18, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'יעד 14 יום מתקרב — יש לתאם המשך',
        עודכן_לאחרונה: isoOffsetDays(-13, 10, 0),
      },
      {
        מזהה_חייל: '21-07',
        סטטוס_טיפול: 'רופא_יחידה',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: isoOffsetDays(-1, 17, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'דוגמה לחריגת 14 יום — נדרש שיבוץ מיידי',
        עודכן_לאחרונה: isoOffsetDays(-15, 12, 0),
      },
      {
        מזהה_חייל: '22-03',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(-3, 9, 0),
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(-1, 9, 0),
        הערה_מנהלתית: 'דוגמה לאיחור בהחזרת ממצאים (48 שעות)',
        עודכן_לאחרונה: isoOffsetDays(-3, 11, 30),
      },
      {
        מזהה_חייל: '12-05',
        סטטוס_טיפול: 'מעקב_חופל',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'בינונית',
        יעד_גג_14_יום: isoOffsetDays(9, 16, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'תזכורת שבועית מול מפקד מחלקה 2 (פלוגה 1)',
        עודכן_לאחרונה: isoOffsetDays(-5, 9, 0),
      },
      {
        מזהה_חייל: '21-11',
        סטטוס_טיפול: 'סגור',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'רגילה',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'טופל והושלם במלואו (דוגמה)',
        עודכן_לאחרונה: isoOffsetDays(-6, 15, 0),
      },
    ],
    slots: [
      {
        id: 'SLT-01',
        date: dateYMD(0),
        startTime: '09:30',
        endTime: '10:00',
        status: 'משובץ',
        assignedReqId: 'DEMO-103',
        assignedSoldierId: '22-09',
      },
      {
        id: 'SLT-02',
        date: dateYMD(1),
        startTime: '10:00',
        endTime: '10:30',
        status: 'משובץ',
        assignedReqId: 'DEMO-105',
        assignedSoldierId: '21-04',
      },
      {
        id: 'SLT-03',
        date: dateYMD(0),
        startTime: '13:30',
        endTime: '14:00',
        status: 'פנוי',
      },
      {
        id: 'SLT-04',
        date: dateYMD(0),
        startTime: '15:00',
        endTime: '15:30',
        status: 'פנוי',
      },
      {
        id: 'SLT-05',
        date: dateYMD(1),
        startTime: '11:30',
        endTime: '12:00',
        status: 'פנוי',
      },
      {
        id: 'SLT-06',
        date: dateYMD(2),
        startTime: '09:00',
        endTime: '09:30',
        status: 'פנוי',
      },
      {
        id: 'SLT-07',
        date: dateYMD(2),
        startTime: '14:00',
        endTime: '14:30',
        status: 'פנוי',
      },
    ],
    webhookLog: [
      {
        id: 'WH-D01',
        timestamp: isoOffsetDays(0, 8, 12),
        targetId: '21C',
        targetRole: 'מפקד_ישיר',
        type: 'APPROVAL_NEEDED',
        message: 'דמו: בקשת מפגש חופ״ל (שגרה) מחייל 21-04. אילוצים: פנוי אחרי 13:00.',
      },
      {
        id: 'WH-D02',
        timestamp: isoOffsetDays(0, 7, 36),
        targetId: '2H',
        targetRole: 'חופל',
        type: 'URGENT_ALERT',
        message: 'דמו: התראה דחופה מחייל 21-07 (DEMO-102). ממתין לאישור מפקד.',
      },
      {
        id: 'WH-D03',
        timestamp: isoOffsetDays(-1, 14, 15),
        targetId: '2T',
        targetRole: 'אחראי_תורנויות',
        type: 'DUTY_BLOCKED',
        message: 'דמו: חסימת תורנות נקבעה עבור חייל 21-04 (מועד הפניה נעול).',
      },
    ],
  };
}

function createInitialDemoSecurityLog(): SecurityLogEntry[] {
  return [
    {
      id: 'DEMO-SEC-1',
      timestamp: isoOffsetDays(0, 9, 5),
      type: 'PIN_CHANGED',
      actor: 'demo-admin',
      detail: 'דוגמה: עודכנה סיסמה לחשבון 2H בתוך ארגז החול',
      severity: 'info',
    },
    {
      id: 'DEMO-SEC-2',
      timestamp: isoOffsetDays(-1, 17, 40),
      type: 'LOGIN_FAILED',
      actor: '21-07',
      detail: 'דוגמה: ניסיון התחברות שגוי (1/5)',
      severity: 'warning',
    },
    {
      id: 'DEMO-SEC-3',
      timestamp: isoOffsetDays(-2, 11, 20),
      type: 'ACCESS_DENIED',
      actor: '21C',
      detail: 'דוגמה: נחסמה גישה לפעולה מחוץ למסגרת מחלקה 1',
      severity: 'warning',
    },
  ];
}

function readDemoStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (!raw) {
      const initial = createInitialDemoStore();
      localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as DemoStore;
    if (!parsed || !Array.isArray(parsed.users) || parsed.users.length === 0) {
      const initial = createInitialDemoStore();
      localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(initial));
      return initial;
    }
    return parsed;
  } catch {
    return createInitialDemoStore();
  }
}

function writeDemoStore(store: DemoStore): void {
  localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
}

export function loadDemoSecurityLog(): SecurityLogEntry[] {
  try {
    const raw = localStorage.getItem(DEMO_SECURITY_LOG_KEY);
    if (!raw) {
      const seed = createInitialDemoSecurityLog();
      localStorage.setItem(DEMO_SECURITY_LOG_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as SecurityLogEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return createInitialDemoSecurityLog();
  }
}

function appendDemoSecurityEvent(
  eventType: SecurityLogEntry['type'],
  actor: string,
  detail: string,
  severity: SecurityLogEntry['severity'] = 'info'
): void {
  const current = loadDemoSecurityLog();
  const next: SecurityLogEntry[] = [
    {
      id: `DEMO-SEC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      type: eventType,
      actor: sanitizePlainText(actor, 40) || 'demo',
      detail: sanitizePlainText(detail, 240),
      severity,
    },
    ...current,
  ].slice(0, MAX_DEMO_SECURITY_LOG);
  try {
    localStorage.setItem(DEMO_SECURITY_LOG_KEY, JSON.stringify(next));
  } catch {
    // ignore quota issues in sandbox
  }
}

export function loadDemoBackupSettings(): BackupSettings {
  try {
    const raw = localStorage.getItem(DEMO_BACKUP_SETTINGS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_BACKUP_SETTINGS,
        autoDailyEnabled: false,
        adminEmail: 'demo@example.invalid',
      };
    }
    return { ...DEFAULT_BACKUP_SETTINGS, ...(JSON.parse(raw) as Partial<BackupSettings>) };
  } catch {
    return { ...DEFAULT_BACKUP_SETTINGS, autoDailyEnabled: false };
  }
}

export function saveDemoBackupSettings(settings: BackupSettings): void {
  localStorage.setItem(DEMO_BACKUP_SETTINGS_KEY, JSON.stringify(settings));
}

export function loadDemoBackupHistory(): BackupHistoryEntry[] {
  try {
    const raw = localStorage.getItem(DEMO_BACKUP_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BackupHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordDemoBackupSnapshot(
  snapshot: BackupSnapshot,
  settings: BackupSettings,
  downloadFlag: boolean
): { entry: BackupHistoryEntry; updatedSettings: BackupSettings } {
  const nowIso = new Date().toISOString();
  const entry: BackupHistoryEntry = {
    id: `DEMO-BKP-${Date.now()}`,
    createdAt: nowIso,
    dateKey: getTodayKey(),
    trigger: snapshot.trigger,
    checksumSha256: snapshot.checksumSha256,
    counts: snapshot.counts,
    destinations: {
      localStore: 'ok',
      fileDuplicate: downloadFlag ? 'downloaded' : 'skipped',
      firebase: 'skipped',
      email: 'queued_local',
    },
    emailTarget: settings.adminEmail || undefined,
    snapshot,
  };
  const nextHistory = [entry, ...loadDemoBackupHistory()].slice(0, MAX_DEMO_BACKUP_HISTORY);
  localStorage.setItem(DEMO_BACKUP_HISTORY_KEY, JSON.stringify(nextHistory));
  const updatedSettings: BackupSettings = {
    ...settings,
    lastRunDate: getTodayKey(),
    lastRunAt: nowIso,
  };
  saveDemoBackupSettings(updatedSettings);
  appendDemoSecurityEvent(
    'UNIT_ARCHIVED',
    snapshot.createdBy,
    `דמו: נוצר גיבוי מבודד בארגז החול (${snapshot.counts.requests} בקשות, ${snapshot.counts.tracking} מעקבים)`,
    'info'
  );
  return { entry, updatedSettings };
}

export function restoreDemoFromSnapshot(data: BackupSnapshot['data']): void {
  const current = readDemoStore();
  const nextUsers =
    Array.isArray(data.users) && data.users.length > 0
      ? data.users
          .filter((u) => u && isSafeIdentifier(String(u.userId || '')) && isValidRole(u.role))
          .map((u) => ({
            ...u,
            pin: u.pin === '[REDACTED]' ? '1234' : u.pin,
          }))
      : current.users;

  if (!nextUsers.some((u) => u.role === 'אדמין')) {
    const fallbackAdmin = current.users.find((u) => u.isProtected) || createInitialDemoUsers()[0];
    nextUsers.unshift(fallbackAdmin);
  }

  writeDemoStore({
    users: nextUsers,
    requests: Array.isArray(data.requests) ? data.requests : current.requests,
    tracking: Array.isArray(data.tracking) ? data.tracking : current.tracking,
    slots: Array.isArray(data.slots) ? data.slots : current.slots,
    webhookLog: Array.isArray(data.webhookLog) ? data.webhookLog : current.webhookLog,
  });
  appendDemoSecurityEvent(
    'BACKUP_RESTORED',
    'demo-admin',
    'דמו: נתוני ארגז החול שוחזרו מנקודת גיבוי',
    'warning'
  );
}

export function getDemoWebhookLog(): WebhookEvent[] {
  return readDemoStore().webhookLog;
}

export function resetDemoStore(): void {
  const fresh = createInitialDemoStore();
  writeDemoStore(fresh);
  localStorage.setItem(DEMO_SECURITY_LOG_KEY, JSON.stringify(createInitialDemoSecurityLog()));
  localStorage.removeItem(DEMO_BACKUP_HISTORY_KEY);
  appendDemoSecurityEvent(
    'LOCAL_RESET',
    'demo-sandbox',
    'ארגז החול של מצב DEMO אופס לנתוני ברירת המחדל',
    'info'
  );
}

function buildDemoBlockedDuties(
  store: DemoStore,
  viewerId: string,
  viewerRole: UserRole,
  viewerUnitScope?: string
): BlockedDutyRecord[] {
  const rows: BlockedDutyRecord[] = [];
  store.tracking.forEach((t) => {
    if (
      t.מועד_תור_קבוע &&
      t.סטטוס_טיפול !== 'סגור' &&
      isWithinDemoScope(viewerId, t.מזהה_חייל, viewerRole, viewerUnitScope)
    ) {
      rows.push({
        מזהה_חייל: t.מזהה_חייל,
        מועד_תור_קבוע: t.מועד_תור_קבוע,
        סטטוס_תורנויות: 'חסום לתורנות',
      });
    }
  });
  store.slots.forEach((s) => {
    if (
      s.status === 'משובץ' &&
      s.assignedSoldierId &&
      isWithinDemoScope(viewerId, s.assignedSoldierId, viewerRole, viewerUnitScope)
    ) {
      rows.push({
        מזהה_חייל: s.assignedSoldierId,
        מועד_תור_קבוע: `${s.date}T${s.startTime}:00`,
        סטטוס_תורנויות: 'חסום (מפגש חופ״ל)',
      });
    }
  });
  return rows.sort((a, b) => a.מועד_תור_קבוע.localeCompare(b.מועד_תור_קבוע));
}

function buildDemoInitialsMap(store: DemoStore, viewer: ManagedUser): Record<string, string> {
  const map: Record<string, string> = {};
  store.users.forEach((u) => {
    if (!u.initials) return;
    const cleanInit = sanitizeInitials(u.initials);
    if (!cleanInit) return;
    if (
      viewer.role === 'אדמין' ||
      normalizeKey(viewer.userId) === normalizeKey(u.userId) ||
      isWithinDemoScope(viewer.userId, u.userId, viewer.role, viewer.unitCode)
    ) {
      map[u.userId.trim().toUpperCase()] = cleanInit;
    }
  });
  return map;
}

function findDemoUser(store: DemoStore, userId: string): ManagedUser | undefined {
  const key = normalizeKey(userId);
  return store.users.find((u) => normalizeKey(u.userId) === key);
}

function resolveDemoAccount(store: DemoStore, userId: string): ManagedUser {
  const existing = findDemoUser(store, userId);
  if (existing) return existing;
  const opt = DEMO_ROLE_OPTIONS.find((r) => normalizeKey(r.userId) === normalizeKey(userId));
  if (opt) {
    return {
      userId: opt.userId,
      pin: DEMO_SESSION_TOKEN,
      role: opt.role,
      unitCode: opt.unitCode,
      label: opt.title,
      initials: opt.initials,
      active: true,
    };
  }
  return createInitialDemoUsers()[0];
}

function trimDemoWebhook(store: DemoStore): void {
  if (store.webhookLog.length > MAX_DEMO_WEBHOOK) {
    store.webhookLog = store.webhookLog.slice(0, MAX_DEMO_WEBHOOK);
  }
}

function nextDemoSlotId(slots: AvailabilitySlot[]): string {
  const maxNum = slots.reduce((max, s) => {
    const match = /^SLT-(\d+)$/i.exec(s.id);
    const val = match ? Number(match[1]) : 0;
    return val > max ? val : max;
  }, 0);
  return `SLT-${String(maxNum + 1).padStart(2, '0')}`;
}

export function enterDemoAsRole(roleId: DemoRoleOptionId): AuthSession {
  const store = readDemoStore();
  const opt = DEMO_ROLE_OPTIONS.find((r) => r.id === roleId) || DEMO_ROLE_OPTIONS[4];
  const account = resolveDemoAccount(store, opt.userId);
  const data = demoDispatch<DashboardData>('loginAndFetch', { userId: account.userId });
  return {
    userId: account.userId,
    pin: DEMO_SESSION_TOKEN,
    role: account.role,
    unitCode: account.unitCode,
    initials: account.initials,
    data,
    mode: 'local',
    isDemo: true,
  };
}

export function demoDispatch<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {}
): T {
  const store = readDemoStore();
  const callerId = String(payload.adminId || payload.userId || 'demo-admin');
  const caller = resolveDemoAccount(store, callerId);

  switch (action) {
    case 'loginAndFetch': {
      const initialsMap = buildDemoInitialsMap(store, caller);
      if (caller.role === 'אחראי_תורנויות') {
        const result: DashboardData = {
          role: caller.role,
          requests: [],
          tracking: [],
          blockedDuties: buildDemoBlockedDuties(store, caller.userId, caller.role, caller.unitCode),
          initials: caller.initials || undefined,
          initialsMap,
        };
        return result as T;
      }

      const requests = store.requests.filter((r) =>
        isWithinDemoScope(caller.userId, r.מזהה_חייל, caller.role, caller.unitCode)
      );
      const tracking = store.tracking.filter((t) =>
        isWithinDemoScope(caller.userId, t.מזהה_חייל, caller.role, caller.unitCode)
      );
      const canViewSlots = ['אדמין', 'חופל', 'מפקד_ישיר', 'ממ', 'מפ'].includes(caller.role);
      const scopedSlots = canViewSlots
        ? store.slots.map((slot) => {
            if (
              slot.status === 'משובץ' &&
              slot.assignedSoldierId &&
              !isWithinDemoScope(caller.userId, slot.assignedSoldierId, caller.role, caller.unitCode)
            ) {
              return { ...slot, assignedReqId: undefined, assignedSoldierId: undefined };
            }
            return slot;
          })
        : undefined;

      const result: DashboardData = {
        role: caller.role,
        requests,
        tracking,
        blockedDuties: buildDemoBlockedDuties(store, caller.userId, caller.role, caller.unitCode),
        slots: scopedSlots,
        initials: caller.initials || undefined,
        initialsMap,
      };
      return result as T;
    }

    case 'listUsers': {
      return [...store.users] as T;
    }

    case 'setUserPin': {
      const targetUserId = sanitizePlainText(payload.targetUserId, 64);
      const newPin = String(payload.newPin || '').trim();
      if (newPin.length < 4 || newPin.length > 24) {
        throw new Error('קוד PIN חייב להכיל בין 4 ל-24 תווים.');
      }
      const user = findDemoUser(store, targetUserId);
      if (!user) throw new Error('החשבון לא נמצא בארגז החול.');
      user.pin = newPin;
      user.updatedAt = new Date().toISOString();
      writeDemoStore(store);
      appendDemoSecurityEvent('PIN_CHANGED', caller.userId, `דמו: עודכנה סיסמה ל-${user.userId}`, 'info');
      return user as T;
    }

    case 'upsertUser': {
      const targetUserId = sanitizePlainText(payload.targetUserId, 64);
      const role = payload.role;
      const unitCode = sanitizePlainText(payload.unitCode || 'ALL', 24).toUpperCase() || 'ALL';
      const label = sanitizePlainText(payload.label || targetUserId, 80);
      const active = payload.active !== undefined ? Boolean(payload.active) : true;
      const pin = String(payload.newPin || '').trim();
      const rawInitials = payload.initials;
      const hasInitialsField = rawInitials !== undefined;
      const initials = hasInitialsField ? sanitizeInitials(rawInitials) : '';

      if (!isSafeIdentifier(targetUserId)) throw new Error('מזהה המשתמש אינו תקין.');
      if (!isValidRole(role)) throw new Error('תפקיד המשתמש אינו תקין.');
      if (hasInitialsField && !isValidInitials(rawInitials)) {
        throw new Error('ראשי תיבות מוגבלים לעד 5 תווים (אותיות, נקודה או גרשיים).');
      }

      const existing = findDemoUser(store, targetUserId);
      if (existing) {
        if (existing.isProtected && !active) {
          throw new Error('לא ניתן להשבית את חשבון האדמין של ארגז החול.');
        }
        existing.role = role;
        existing.unitCode = unitCode;
        existing.label = label;
        existing.active = active;
        if (hasInitialsField) existing.initials = initials || undefined;
        if (pin) existing.pin = pin;
        existing.updatedAt = new Date().toISOString();
        writeDemoStore(store);
        appendDemoSecurityEvent('USER_MODIFIED', caller.userId, `דמו: עודכן חשבון ${existing.userId}`, 'info');
        return existing as T;
      }

      const created: ManagedUser = {
        userId: targetUserId,
        pin: pin || generateSecurePin(6),
        role,
        unitCode,
        label,
        active,
        initials: initials || undefined,
        updatedAt: new Date().toISOString(),
      };
      store.users.push(created);
      writeDemoStore(store);
      appendDemoSecurityEvent('USER_MODIFIED', caller.userId, `דמו: נוצר חשבון ${created.userId}`, 'info');
      return created as T;
    }

    case 'deleteUser': {
      const targetUserId = sanitizePlainText(payload.targetUserId, 64);
      const idx = store.users.findIndex((u) => normalizeKey(u.userId) === normalizeKey(targetUserId));
      if (idx === -1) throw new Error('החשבון לא נמצא.');
      if (store.users[idx].isProtected) {
        throw new Error('לא ניתן למחוק את חשבון האדמין הראשי של מצב DEMO.');
      }
      store.users.splice(idx, 1);
      writeDemoStore(store);
      appendDemoSecurityEvent('USER_DELETED', caller.userId, `דמו: נמחק חשבון ${targetUserId}`, 'warning');
      return { deleted: targetUserId } as T;
    }

    case 'submitRequest': {
      const soldierId = sanitizePlainText(payload.soldierId, 40).toUpperCase();
      if (!soldierId) throw new Error('חסר מזהה חייל.');
      const channel: InputChannel = ALLOWED_CHANNELS.includes(payload.channel as InputChannel)
        ? (payload.channel as InputChannel)
        : 'WebForm';
      const requestType: RequestType = ALLOWED_REQUEST_TYPES.includes(payload.requestType as RequestType)
        ? (payload.requestType as RequestType)
        : 'שגרה';
      const constraints = sanitizePlainText(payload.constraints, 280) || 'ללא אילוצים';
      const reqId = `DEMO-${Math.floor(200 + Math.random() * 799)}`;
      store.requests.unshift({
        מזהה_בקשה: reqId,
        מזהה_חייל: soldierId,
        תאריך_בקשה: new Date().toISOString(),
        ערוץ_קלט: channel,
        סוג_בקשה: requestType,
        אילוצי_זמינות: constraints,
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      });
      store.webhookLog.unshift({
        id: `WH-D${Date.now().toString().slice(-3)}`,
        timestamp: new Date().toISOString(),
        targetId: requestType === 'דחוף' ? '2H' : '21C',
        targetRole: requestType === 'דחוף' ? 'חופל' : 'מפקד_ישיר',
        type: requestType === 'דחוף' ? 'URGENT_ALERT' : 'APPROVAL_NEEDED',
        message: `דמו: בקשה ${reqId} (${requestType}) מחייל ${soldierId}. אילוצים: ${constraints}.`,
      });
      trimDemoWebhook(store);
      writeDemoStore(store);
      return { reqId } as T;
    }

    case 'approveRequest': {
      const reqId = sanitizePlainText(payload.reqId, 40);
      const requestedSlotId = payload.slotId ? sanitizePlainText(payload.slotId, 40) : '';
      const req = store.requests.find((r) => r.מזהה_בקשה === reqId);
      if (!req) throw new Error('הבקשה לא נמצאה');
      if (req.סטטוס_אישור_מפקד !== 'ממתין') throw new Error('לא ניתן לאשר בקשה שכבר טופלה.');

      const slot = requestedSlotId
        ? store.slots.find((s) => s.id === requestedSlotId && s.status === 'פנוי')
        : store.slots
            .filter((s) => s.status === 'פנוי')
            .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))[0];
      if (!slot) throw new Error('אין סלוטים פנויים בארגז החול. פתח סלוט חדש במסך חופ״ל.');

      slot.status = 'משובץ';
      slot.assignedReqId = req.מזהה_בקשה;
      slot.assignedSoldierId = req.מזהה_חייל;
      req.סטטוס_אישור_מפקד = 'אושר';
      req.מזהה_סלוט_משובץ = `${slot.id} (${slot.date} ${slot.startTime})`;
      store.webhookLog.unshift({
        id: `WH-D${Date.now().toString().slice(-3)}`,
        timestamp: new Date().toISOString(),
        targetId: req.מזהה_חייל,
        targetRole: 'אחראי_תורנויות',
        type: 'ASSIGNED',
        message: `דמו: בקשה ${req.מזהה_בקשה} שובצה לתאריך ${slot.date} בשעה ${slot.startTime}–${slot.endTime}.`,
      });
      trimDemoWebhook(store);
      writeDemoStore(store);
      return {
        slotDate: slot.date,
        slotTime: `${slot.startTime}–${slot.endTime}`,
        slotId: slot.id,
      } as T;
    }

    case 'rejectRequest': {
      const reqId = sanitizePlainText(payload.reqId, 40);
      const req = store.requests.find((r) => r.מזהה_בקשה === reqId);
      if (!req) throw new Error('הבקשה לא נמצאה');
      req.סטטוס_אישור_מפקד = 'נדחה';
      writeDemoStore(store);
      return { ok: true } as T;
    }

    case 'addAvailabilitySlot': {
      const date = String(payload.date || '').trim();
      const startTime = String(payload.startTime || '').trim();
      const endTime = String(payload.endTime || '').trim();
      if (!isValidDateYMD(date) || !isValidTimeHM(startTime) || !isValidTimeHM(endTime)) {
        throw new Error('יש למלא תאריך ושעות תקינים.');
      }
      if (endTime <= startTime) throw new Error('שעת הסיום חייבת להיות מאוחרת משעת ההתחלה.');
      const newSlot: AvailabilitySlot = {
        id: nextDemoSlotId(store.slots),
        date,
        startTime,
        endTime,
        status: 'פנוי',
      };
      store.slots.push(newSlot);
      store.slots.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
      writeDemoStore(store);
      return newSlot as T;
    }

    case 'deleteSlot': {
      const slotId = sanitizePlainText(payload.slotId, 40);
      const idx = store.slots.findIndex((s) => s.id === slotId && s.status === 'פנוי');
      if (idx === -1) throw new Error('ניתן למחוק רק סלוטים פנויים.');
      store.slots.splice(idx, 1);
      writeDemoStore(store);
      return { deleted: slotId } as T;
    }

    case 'updateFollowUp': {
      const soldierId = sanitizePlainText(payload.soldierId, 40).toUpperCase();
      if (!soldierId) throw new Error('חסר מזהה חייל.');
      const status: TreatmentStatus = ALLOWED_TREATMENT_STATUSES.includes(
        payload.status as TreatmentStatus
      )
        ? (payload.status as TreatmentStatus)
        : 'סגור';
      const fixedAppointment = sanitizePlainText(payload.fixedAppointment, 40);
      const urgency: UrgencyLevel = ALLOWED_URGENCIES.includes(payload.urgency as UrgencyLevel)
        ? (payload.urgency as UrgencyLevel)
        : 'רגילה';
      const adminNote = sanitizePlainText(payload.adminNote, 280);
      let isoAppt = '';
      if (fixedAppointment) {
        const parsedDate = new Date(fixedAppointment);
        if (Number.isNaN(parsedDate.getTime())) throw new Error('מועד התור הקבוע אינו תקין.');
        isoAppt = parsedDate.toISOString();
      }
      const { deadline14Days, deadline48Hours } = computeDeadlines(status, isoAppt);
      const nextRecord: TrackingRecord = {
        מזהה_חייל: soldierId,
        סטטוס_טיפול: status,
        מועד_תור_קבוע: isoAppt,
        דרגת_דחיפות: urgency,
        יעד_גג_14_יום: deadline14Days,
        יעד_החזרת_ממצאים_48_שעות: deadline48Hours,
        הערה_מנהלתית: adminNote,
        עודכן_לאחרונה: new Date().toISOString(),
      };
      const existing = store.tracking.find((t) => t.מזהה_חייל === soldierId);
      if (existing) Object.assign(existing, nextRecord);
      else store.tracking.unshift(nextRecord);
      writeDemoStore(store);
      return nextRecord as T;
    }

    case 'exportMilitary': {
      const format = ((payload.format as ExportFormat) || 'COPY').toUpperCase() as ExportFormat;
      const visibleTracking = store.tracking.filter((t) =>
        isWithinDemoScope(caller.userId, t.מזהה_חייל, caller.role, caller.unitCode)
      );
      const initialsMap = buildDemoInitialsMap(store, caller);
      const headers = [
        'מזהה_חייל',
        'ראשי_תיבות',
        'סטטוס_טיפול',
        'מועד_תור_קבוע',
        'דחיפות',
        'יעד_14_יום',
        'ממצאים_48_שעות',
        'הערה_מנהלתית',
      ];
      const rows = visibleTracking.map((t) => [
        t.מזהה_חייל,
        initialsMap[t.מזהה_חייל.trim().toUpperCase()] || '',
        t.סטטוס_טיפול,
        t.מועד_תור_קבוע ? formatHebrewDateTime(t.מועד_תור_קבוע) : '',
        t.דרגת_דחיפות,
        t.יעד_גג_14_יום ? formatHebrewDateTime(t.יעד_גג_14_יום) : '',
        t.יעד_החזרת_ממצאים_48_שעות ? formatHebrewDateTime(t.יעד_החזרת_ממצאים_48_שעות) : '',
        sanitizePlainText(t.הערה_מנהלתית, 280),
      ]);
      if (format === 'CSV') {
        const lines = [
          headers.map((h) => `"${sanitizeCsvCell(h)}"`).join(','),
          ...rows.map((r) => r.map((c) => `"${sanitizeCsvCell(c)}"`).join(',')),
        ];
        return ('\uFEFF' + lines.join('\n')) as T;
      }
      if (format === 'TSV') {
        return [
          headers.map((h) => sanitizeCsvCell(h)).join('\t'),
          ...rows.map((r) => r.map((c) => sanitizeCsvCell(c)).join('\t')),
        ].join('\n') as T;
      }
      return [
        `[DEMO] דוח סוף יום חופ״ל (נתוני הדגמה בלבד) | ${new Date().toLocaleDateString('he-IL')}`,
        `סה״כ רשומות פתוחות: ${visibleTracking.filter((t) => t.סטטוס_טיפול !== 'סגור').length}`,
        '----------------------------------------',
        ...rows.map((r) => {
          const idLabel = r[1] ? `${r[0]} · ${r[1]}` : r[0];
          return `${sanitizeCsvCell(idLabel)} | ${r[2]} | דחיפות: ${r[4]}${r[3] ? ` | תור קבוע: ${r[3]}` : ''}${r[5] ? ` | יעד 14 יום: ${r[5]}` : ''}${r[6] ? ` | ממצאים 48 ש׳: ${r[6]}` : ''}`;
        }),
      ].join('\n') as T;
    }

    case 'resetUnitData': {
      const rawUnit = sanitizePlainText(payload.unitCode, 24).toUpperCase();
      const confirmUnit = sanitizePlainText(payload.confirmUnitCode, 24).toUpperCase();
      if (!rawUnit || rawUnit === 'ALL') throw new Error('יש לבחור מסגרת ספציפית לאיפוס.');
      if (confirmUnit !== rawUnit) {
        throw new Error(`לאימות האיפוס יש להקליד בדיוק ${rawUnit}.`);
      }
      const rawAction = String(payload.soldierAction || 'reset_pins');
      const soldierAction: UnitSoldierResetAction =
        rawAction === 'delete' || rawAction === 'disable' ? rawAction : 'reset_pins';

      const prevReq = store.requests.length;
      store.requests = store.requests.filter((r) => !matchesDemoResetScope(r.מזהה_חייל, rawUnit));
      const deletedRequests = prevReq - store.requests.length;

      const prevTrack = store.tracking.length;
      store.tracking = store.tracking.filter((t) => !matchesDemoResetScope(t.מזהה_חייל, rawUnit));
      const deletedTracking = prevTrack - store.tracking.length;

      let releasedSlots = 0;
      store.slots.forEach((s) => {
        if (s.status === 'משובץ' && s.assignedSoldierId && matchesDemoResetScope(s.assignedSoldierId, rawUnit)) {
          s.status = 'פנוי';
          s.assignedReqId = undefined;
          s.assignedSoldierId = undefined;
          releasedSlots += 1;
        }
      });

      let affectedUsers = 0;
      let protectedSkipped = 0;
      const now = new Date().toISOString();
      if (soldierAction === 'delete') {
        store.users = store.users.filter((u) => {
          const inUnit = matchesDemoResetScope(u.unitCode, rawUnit) || matchesDemoResetScope(u.userId, rawUnit);
          if (!inUnit) return true;
          if (u.isProtected || u.role === 'אדמין') {
            protectedSkipped += 1;
            return true;
          }
          if (u.role !== 'חייל') return true;
          affectedUsers += 1;
          return false;
        });
      } else {
        store.users.forEach((u) => {
          const inUnit = matchesDemoResetScope(u.unitCode, rawUnit) || matchesDemoResetScope(u.userId, rawUnit);
          if (!inUnit) return;
          if (u.isProtected || u.role === 'אדמין') {
            protectedSkipped += 1;
            return;
          }
          if (u.role !== 'חייל') return;
          if (soldierAction === 'disable') u.active = false;
          else {
            u.initials = undefined;
            u.pin = generateSecurePin(6);
            u.active = true;
          }
          u.updatedAt = now;
          affectedUsers += 1;
        });
      }

      writeDemoStore(store);
      appendDemoSecurityEvent(
        'UNIT_RESET',
        caller.userId,
        `דמו: איפוס מסגרת ${rawUnit} (${deletedRequests} בקשות, ${deletedTracking} מעקבים)`,
        'warning'
      );
      const result: UnitResetResult = {
        unitCode: rawUnit,
        deletedRequests,
        deletedTracking,
        releasedSlots,
        affectedUsers,
        protectedSkipped,
        soldierAction,
      };
      return result as T;
    }

    default:
      throw new Error(`פעולת דמו לא מוכרת: ${action}`);
  }
}
