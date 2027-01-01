import {
  ApprovalStatus,
  AvailabilitySlot,
  BackendConfig,
  BlockedDutyRecord,
  DashboardData,
  DemoAccount,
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
  commanderIdForSoldier,
  isWithinCommanderScope,
  matchesUnitScopeCode,
  parseUnitId,
} from './unitUtils';
import {
  checkLoginLockout,
  clearLoginFailures,
  generateSecurePin,
  isAllowedScriptUrl,
  isSafeIdentifier,
  isValidDateYMD,
  isValidInitials,
  isValidRole,
  isValidTimeHM,
  logSecurityEvent,
  recordFailedLogin,
  sanitizeCsvCell,
  sanitizeInitials,
  sanitizePlainText,
} from './security';

const MAX_WEBHOOK_LOG = 100;
const ALLOWED_REQUEST_TYPES: RequestType[] = ['שגרה', 'מעקב', 'דחוף'];
const ALLOWED_CHANNELS: InputChannel[] = ['WebForm', 'WhatsApp', 'ידני'];
const ALLOWED_TREATMENT_STATUSES: TreatmentStatus[] = [
  'סגור',
  'מעקב_חופל',
  'רופא_יחידה',
  'הפניה_חיצונית',
];
const ALLOWED_URGENCIES: UrgencyLevel[] = ['רגילה', 'בינונית', 'דחופה'];

const CONFIG_KEY = 'hofel_backend_config_v1';
const STORE_KEY = 'hofel_local_store_v4';

export const DEFAULT_APPS_SCRIPT_DEPLOYMENT = {
  version: 'Version 2',
  deployedAt: 'Dec 31, 2026, 8:15 PM',
  deploymentId:
    'AKfycbyGwblWgDG0IYEfJ2IOVrusS9MOhexKuALE6DI1eLEDciS5ulnvWqiGWsrf5Wc7HrCH1g',
  scriptUrl:
    'https://script.google.com/macros/s/AKfycbyGwblWgDG0IYEfJ2IOVrusS9MOhexKuALE6DI1eLEDciS5ulnvWqiGWsrf5Wc7HrCH1g/exec',
} as const;

declare global {
  interface Window {
    HOFEL_CONFIG?: {
      scriptUrl?: string;
    };
  }
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    userId: '12H',
    pin: '5501',
    role: 'חופל',
    unitCode: '12',
    label: 'חופ״ל · גדוד 1, פלוגה 2',
    scopeNote: 'קוד תפקיד H (חופ״ל)',
    initials: 'ד.ל',
  },
  {
    userId: '12MP',
    pin: '4444',
    role: 'מפ',
    unitCode: '12',
    label: 'מ״פ · גדוד 1, פלוגה 2',
    scopeNote: 'קוד תפקיד MP (כל המחלקות בפלוגה)',
    initials: 'א.מ',
  },
  {
    userId: '121MM',
    pin: '3333',
    role: 'ממ',
    unitCode: '121',
    label: 'מ״מ · גדוד 1, פלוגה 2, מחלקה 1',
    scopeNote: 'קוד תפקיד MM (מחלקה 1)',
    initials: 'נ.ש',
  },
  {
    userId: '121C',
    pin: '2222',
    role: 'מפקד_ישיר',
    unitCode: '121',
    label: 'מפקד כיתה · גדוד 1, פלוגה 2, מחלקה 1',
    scopeNote: 'קוד תפקיד C (כיתה/מחלקה 1)',
    initials: 'ר.ב',
  },
  {
    userId: '12T',
    pin: '6666',
    role: 'אחראי_תורנויות',
    unitCode: '12',
    label: 'משק תורנויות · גדוד 1, פלוגה 2',
    scopeNote: 'קוד תפקיד T (חסימות זמן בלבד)',
    initials: 'ת.ג',
  },
  {
    userId: '121-04',
    pin: '1111',
    role: 'חייל',
    unitCode: '121',
    label: 'חייל · 121-04',
    scopeNote: 'גדוד 1, פלוגה 2, מחלקה 1 (הגשה וצפייה אישית)',
    initials: 'י.כ',
  },
];

interface LocalStore {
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

function createInitialUsers(): ManagedUser[] {
  const now = new Date().toISOString();

  return [
    {
      userId: 'oriyayo007',
      pin: '140868',
      role: 'אדמין',
      unitCode: 'ALL',
      label: 'בעלת החשבון (Admin מלא)',
      active: true,
      isProtected: true,
      updatedAt: now,
    },
    {
      userId: '12H',
      pin: '5501',
      role: 'חופל',
      unitCode: '12',
      label: 'חופ״ל גדוד 1, פלוגה 2',
      initials: 'ד.ל',
      active: true,
      updatedAt: now,
    },
    {
      userId: '1H',
      pin: '5555',
      role: 'חופל',
      unitCode: '1',
      label: 'חופ״ל גדוד 1',
      active: true,
      updatedAt: now,
    },
    {
      userId: '12T',
      pin: '6666',
      role: 'אחראי_תורנויות',
      unitCode: '12',
      label: 'משק תורנויות גדוד 1, פלוגה 2',
      initials: 'ת.ג',
      active: true,
      updatedAt: now,
    },
    {
      userId: '12MP',
      pin: '4444',
      role: 'מפ',
      unitCode: '12',
      label: 'מ״פ גדוד 1, פלוגה 2',
      initials: 'א.מ',
      active: true,
      updatedAt: now,
    },
    {
      userId: '121MM',
      pin: '3333',
      role: 'ממ',
      unitCode: '121',
      label: 'מ״מ גדוד 1, פלוגה 2, מחלקה 1',
      initials: 'נ.ש',
      active: true,
      updatedAt: now,
    },
    {
      userId: '121C',
      pin: '2222',
      role: 'מפקד_ישיר',
      unitCode: '121',
      label: 'מפקד כיתה גדוד 1, פלוגה 2, מחלקה 1',
      initials: 'ר.ב',
      active: true,
      updatedAt: now,
    },
    {
      userId: '121-04',
      pin: '1111',
      role: 'חייל',
      unitCode: '121',
      label: 'חייל 121-04',
      initials: 'י.כ',
      active: true,
      updatedAt: now,
    },
  ];
}

function createInitialStore(): LocalStore {
  return {
    users: createInitialUsers(),
    requests: [
      {
        מזהה_בקשה: 'REQ-104201',
        מזהה_חייל: '121-04',
        תאריך_בקשה: isoOffsetDays(0, 8, 15),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'פנוי אחרי השעה 13:00',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104198',
        מזהה_חייל: '121-07',
        תאריך_בקשה: isoOffsetDays(0, 7, 40),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'דחוף',
        אילוצי_זמינות: 'זמין מיידית (ללא שמירה עד 12:00)',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104182',
        מזהה_חייל: '122-09',
        תאריך_בקשה: isoOffsetDays(-1, 16, 20),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'זמין בשעות הבוקר',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-01 (${dateYMD(0)} 09:30)`,
      },
      {
        מזהה_בקשה: 'REQ-104190',
        מזהה_חייל: '123-03',
        תאריך_בקשה: isoOffsetDays(0, 9, 5),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'לא בזמן אימון בוקר',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104175',
        מזהה_חייל: '145-11',
        תאריך_בקשה: isoOffsetDays(-2, 11, 10),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'פנוי יום ג׳',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-02 (${dateYMD(1)} 10:00)`,
      },
      {
        מזהה_בקשה: 'REQ-104215',
        מזהה_חייל: '234-02',
        תאריך_בקשה: isoOffsetDays(0, 10, 0),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'פנוי בצהריים',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
    ],
    tracking: [
      {
        מזהה_חייל: '121-04',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(3, 11, 30),
        דרגת_דחיפות: 'בינונית',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(5, 11, 30),
        הערה_מנהלתית: 'נדרשת הסעה הלוך-חזור (מועד קבוע)',
        עודכן_לאחרונה: isoOffsetDays(-1, 14, 0),
      },
      {
        מזהה_חייל: '122-09',
        סטטוס_טיפול: 'מעקב_חופל',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'רגילה',
        יעד_גג_14_יום: isoOffsetDays(1, 18, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'מעקב מנהלתי והערכת המשך (ימי ב׳)',
        עודכן_לאחרונה: isoOffsetDays(-12, 10, 0),
      },
      {
        מזהה_חייל: '123-03',
        סטטוס_טיפול: 'רופא_יחידה',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: isoOffsetDays(6, 17, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'ממתין לשיבוץ רופא יחידה — ללא חריגת 14 יום',
        עודכן_לאחרונה: isoOffsetDays(-8, 12, 0),
      },
      {
        מזהה_חייל: '145-11',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(1, 8, 45),
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(3, 8, 45),
        הערה_מנהלתית: 'מועד חיצוני נעול — אין לשבץ לתורנות באותו בוקר',
        עודכן_לאחרונה: isoOffsetDays(-2, 15, 30),
      },
      {
        מזהה_חייל: '351-06',
        סטטוס_טיפול: 'מעקב_חופל',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'בינונית',
        יעד_גג_14_יום: isoOffsetDays(9, 16, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'תזכורת שבועית מול מ"פ 35MP',
        עודכן_לאחרונה: isoOffsetDays(-5, 9, 0),
      },
    ],
    slots: [
      {
        id: 'SLT-01',
        date: dateYMD(0),
        startTime: '09:30',
        endTime: '10:00',
        status: 'משובץ',
        assignedReqId: 'REQ-104182',
        assignedSoldierId: '122-09',
      },
      {
        id: 'SLT-02',
        date: dateYMD(1),
        startTime: '10:00',
        endTime: '10:30',
        status: 'משובץ',
        assignedReqId: 'REQ-104175',
        assignedSoldierId: '145-11',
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
        startTime: '14:30',
        endTime: '15:00',
        status: 'פנוי',
      },
      {
        id: 'SLT-05',
        date: dateYMD(1),
        startTime: '11:00',
        endTime: '11:30',
        status: 'פנוי',
      },
      {
        id: 'SLT-06',
        date: dateYMD(1),
        startTime: '16:00',
        endTime: '16:30',
        status: 'פנוי',
      },
    ],
    webhookLog: [
      {
        id: 'WH-001',
        timestamp: isoOffsetDays(0, 8, 16),
        targetId: '121C',
        targetRole: 'מפקד_ישיר',
        type: 'APPROVAL_NEEDED',
        message:
          'בקשת מפגש חופ"ל (שגרה) מחייל 121-04. אילוצים: פנוי אחרי השעה 13:00. לאישור אוטומטי השב: אשר REQ-104201',
      },
      {
        id: 'WH-002',
        timestamp: isoOffsetDays(0, 7, 41),
        targetId: '12H',
        targetRole: 'חופל',
        type: 'URGENT_ALERT',
        message:
          'התראה דחופה: בקשת מפגש חופ"ל מחייל 121-07 (REQ-104198). ממתין לאישור מפקד כיתה 121C.',
      },
    ],
  };
}

function readLocalStore(): LocalStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) {
      const initial = createInitialStore();
      localStorage.setItem(STORE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as LocalStore;
    if (!parsed.users || !Array.isArray(parsed.users) || parsed.users.length === 0) {
      parsed.users = createInitialUsers();
      localStorage.setItem(STORE_KEY, JSON.stringify(parsed));
    } else {
      // Migrate legacy protected admin identifier to oriyayo007 without losing local data
      const legacyIdx = parsed.users.findIndex(
        (u) => u.isProtected && normalizeUserKey(u.userId) === 'chiefhopelet'
      );
      if (legacyIdx >= 0) {
        parsed.users[legacyIdx] = {
          ...parsed.users[legacyIdx],
          userId: 'oriyayo007',
          pin: '140868',
          role: 'אדמין',
          unitCode: 'ALL',
          active: true,
          isProtected: true,
          updatedAt: new Date().toISOString(),
        };
        localStorage.setItem(STORE_KEY, JSON.stringify(parsed));
      }
    }
    return parsed;
  } catch {
    return createInitialStore();
  }
}

function writeLocalStore(store: LocalStore): void {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

export function resetLocalStore(): void {
  localStorage.setItem(STORE_KEY, JSON.stringify(createInitialStore()));
}

export function getWebhookLog(): WebhookEvent[] {
  return readLocalStore().webhookLog;
}

export function loadBackendConfig(): BackendConfig {
  const defaultUrl =
    (typeof window !== 'undefined' && window.HOFEL_CONFIG?.scriptUrl) ||
    import.meta.env.VITE_SCRIPT_URL ||
    DEFAULT_APPS_SCRIPT_DEPLOYMENT.scriptUrl;
  const safeDefaultUrl = isAllowedScriptUrl(defaultUrl)
    ? defaultUrl.trim()
    : DEFAULT_APPS_SCRIPT_DEPLOYMENT.scriptUrl;

  try {
    const saved = localStorage.getItem(CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as BackendConfig;
      const resolvedUrl =
        parsed.scriptUrl && isAllowedScriptUrl(parsed.scriptUrl)
          ? parsed.scriptUrl.trim()
          : safeDefaultUrl;
      if (parsed.mode === 'live') {
        return { mode: 'live', scriptUrl: resolvedUrl };
      }
      return {
        mode: parsed.mode || 'local',
        scriptUrl: resolvedUrl,
      };
    }
  } catch {
    // ignore storage errors
  }

  return { mode: 'live', scriptUrl: safeDefaultUrl };
}

export function saveBackendConfig(config: BackendConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
}

function normalizeUserKey(id: string): string {
  return id.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function buildBlockedDuties(
  store: LocalStore,
  viewerId: string,
  viewerRole: UserRole,
  viewerUnitScope?: string
): BlockedDutyRecord[] {
  const rows: BlockedDutyRecord[] = [];
  store.tracking.forEach((t) => {
    if (
      t.מועד_תור_קבוע &&
      t.סטטוס_טיפול !== 'סגור' &&
      isWithinCommanderScope(viewerId, t.מזהה_חייל, viewerRole, viewerUnitScope)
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
      isWithinCommanderScope(viewerId, s.assignedSoldierId, viewerRole, viewerUnitScope)
    ) {
      rows.push({
        מזהה_חייל: s.assignedSoldierId,
        מועד_תור_קבוע: `${s.date}T${s.startTime}:00`,
        סטטוס_תורנויות: 'חסום (מפגש חופ"ל)',
      });
    }
  });
  return rows.sort((a, b) => a.מועד_תור_קבוע.localeCompare(b.מועד_תור_קבוע));
}

function findManagedUser(store: LocalStore, userId: string): ManagedUser | undefined {
  const key = normalizeUserKey(userId);
  return store.users.find((u) => normalizeUserKey(u.userId) === key);
}

function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function resolveAccount(store: LocalStore, userId: string, pin: string): ManagedUser | null {
  const cleanPin = pin.trim();
  const managed = findManagedUser(store, userId);

  if (managed) {
    if (!managed.active) {
      throw new Error('חשבון זה הושבת על ידי האדמין.');
    }
    if (!constantTimeEqual(managed.pin, cleanPin)) {
      return null;
    }
    return managed;
  }

  // Dynamic local-mode login for unmanaged G[1-3]P[1-5]M[1-5] codes
  const parsed = parseUnitId(userId);
  if (!parsed.isValid) return null;

  const suffix = (parsed.suffix || '').toUpperCase();
  if ((suffix === 'C' || suffix === 'CMD') && cleanPin === '2222') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'מפקד_ישיר',
      unitCode: parsed.unitPrefix,
      label: `מפקד כיתה · ${parsed.unitPrefix}`,
      active: true,
    };
  }
  if (suffix === 'MM' && cleanPin === '3333') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'ממ',
      unitCode: parsed.unitPrefix,
      label: `מ"מ · ${parsed.unitPrefix}`,
      active: true,
    };
  }
  if (suffix === 'MP' && cleanPin === '4444') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'מפ',
      unitCode: parsed.unitPrefix,
      label: `מ"פ · ${parsed.unitPrefix}`,
      active: true,
    };
  }
  if ((suffix === 'H' || suffix === 'MEDIC') && cleanPin === '5555') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'חופל',
      unitCode: parsed.unitPrefix,
      label: `חופ"ל · ${parsed.unitPrefix}`,
      active: true,
    };
  }
  if ((suffix === 'T' || suffix === 'DUTY') && cleanPin === '6666') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'אחראי_תורנויות',
      unitCode: parsed.unitPrefix,
      label: `משק תורנויות · ${parsed.unitPrefix}`,
      active: true,
    };
  }
  if (cleanPin === '1111') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'חייל',
      unitCode: parsed.unitPrefix,
      label: `חייל · ${parsed.unitPrefix}`,
      active: true,
    };
  }
  return null;
}

function assertAdmin(store: LocalStore, userId: string, pin: string): ManagedUser {
  const account = findManagedUser(store, userId);
  if (
    !account ||
    !account.active ||
    !constantTimeEqual(account.pin, pin.trim()) ||
    account.role !== 'אדמין'
  ) {
    logSecurityEvent('ACCESS_DENIED', userId || 'unknown', 'ניסיון גישה לפעולת אדמין ללא הרשאה', 'critical');
    throw new Error('אין הרשאת אדמין (נדרש חשבון oriyayo007).');
  }
  return account;
}

function assertAuthenticated(
  store: LocalStore,
  userId: string,
  pin: string,
  allowedRoles?: UserRole[]
): ManagedUser {
  const account = resolveAccount(store, userId, pin);
  if (!account) {
    logSecurityEvent('ACCESS_DENIED', userId || 'unknown', 'פעולה נדחתה עקב אימות חסר או שגוי', 'warning');
    throw new Error('נדרש אימות משתמש תקף לביצוע פעולה זו.');
  }
  if (allowedRoles && !allowedRoles.includes(account.role)) {
    logSecurityEvent(
      'ACCESS_DENIED',
      account.userId,
      `פעולה נדחתה עקב הרשאה חסרה (${account.role})`,
      'warning'
    );
    throw new Error('אין לך הרשאה מתאימה לביצוע פעולה זו.');
  }
  return account;
}

function trimWebhookLog(store: LocalStore): void {
  if (store.webhookLog.length > MAX_WEBHOOK_LOG) {
    store.webhookLog = store.webhookLog.slice(0, MAX_WEBHOOK_LOG);
  }
}

function nextSlotId(slots: AvailabilitySlot[]): string {
  const maxNum = slots.reduce((max, s) => {
    const match = /^SLT-(\d+)$/i.exec(s.id);
    const val = match ? Number(match[1]) : 0;
    return val > max ? val : max;
  }, 0);
  return `SLT-${String(maxNum + 1).padStart(2, '0')}`;
}

function buildScopedInitialsMap(store: LocalStore, viewer: ManagedUser): Record<string, string> {
  const map: Record<string, string> = {};
  store.users.forEach((u) => {
    if (!u.initials) return;
    const cleanInit = sanitizeInitials(u.initials);
    if (!cleanInit) return;
    if (
      viewer.role === 'אדמין' ||
      normalizeUserKey(viewer.userId) === normalizeUserKey(u.userId) ||
      isWithinCommanderScope(viewer.userId, u.userId, viewer.role, viewer.unitCode)
    ) {
      map[u.userId.trim().toUpperCase()] = cleanInit;
    }
  });
  return map;
}

function localDispatch<T>(action: string, payload: Record<string, unknown>): T {
  const store = readLocalStore();

  switch (action) {
    case 'loginAndFetch': {
      const userId = sanitizePlainText(payload.userId, 64);
      const pin = String(payload.pin || '').trim();
      if (!isSafeIdentifier(userId)) {
        logSecurityEvent('INVALID_INPUT_BLOCKED', 'login', 'מזהה כניסה לא חוקי נחסם', 'warning');
        throw new Error('מזהה המשתמש אינו תקין.');
      }

      const lock = checkLoginLockout(userId);
      if (lock.locked) {
        logSecurityEvent('LOGIN_LOCKED', userId, `ניסיון כניסה בזמן נעילה (${lock.secondsLeft} שנ׳)`, 'warning');
        throw new Error(`החשבון ננעל זמנית עקב ריבוי ניסיונות כושלים. נסה שוב בעוד ${lock.secondsLeft} שניות.`);
      }

      const account = resolveAccount(store, userId, pin);
      if (!account) {
        const res = recordFailedLogin(userId);
        logSecurityEvent(
          res.locked ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
          userId,
          res.locked
            ? `ננעלה גישה ל-60 שניות לאחר ${res.attempts} כשלים`
            : `ניסיון התחברות כושל (${res.attempts}/5)`,
          res.locked ? 'critical' : 'warning'
        );
        throw new Error(
          res.locked
            ? 'יותר מדי ניסיונות כושלים. הגישה ננעלה ל-60 שניות.'
            : 'מזהה או קוד PIN שגויים.'
        );
      }

      clearLoginFailures(userId);

      const initialsMap = buildScopedInitialsMap(store, account);

      if (account.role === 'אחראי_תורנויות') {
        const result: DashboardData = {
          role: account.role,
          requests: [],
          tracking: [],
          blockedDuties: buildBlockedDuties(store, account.userId, account.role, account.unitCode),
          initials: account.initials || undefined,
          initialsMap,
        };
        return result as T;
      }

      const requests = store.requests.filter((r) =>
        isWithinCommanderScope(account.userId, r.מזהה_חייל, account.role, account.unitCode)
      );
      const tracking = store.tracking.filter((t) =>
        isWithinCommanderScope(account.userId, t.מזהה_חייל, account.role, account.unitCode)
      );

      const canViewSlots =
        account.role === 'אדמין' ||
        account.role === 'חופל' ||
        account.role === 'מפקד_ישיר' ||
        account.role === 'ממ' ||
        account.role === 'מפ';
      const scopedSlots = canViewSlots
        ? store.slots.map((slot) => {
            if (
              slot.status === 'משובץ' &&
              slot.assignedSoldierId &&
              !isWithinCommanderScope(
                account.userId,
                slot.assignedSoldierId,
                account.role,
                account.unitCode
              )
            ) {
              return {
                ...slot,
                assignedReqId: undefined,
                assignedSoldierId: undefined,
              };
            }
            return slot;
          })
        : undefined;

      const result: DashboardData = {
        role: account.role,
        requests,
        tracking,
        blockedDuties: buildBlockedDuties(store, account.userId, account.role, account.unitCode),
        slots: scopedSlots,
        initials: account.initials || undefined,
        initialsMap,
      };
      return result as T;
    }

    case 'listUsers': {
      assertAdmin(store, String(payload.userId || ''), String(payload.pin || ''));
      return [...store.users] as T;
    }

    case 'setUserPin': {
      const admin = assertAdmin(store, String(payload.adminId || payload.userId || ''), String(payload.adminPin || payload.pin || ''));
      const targetUserId = sanitizePlainText(payload.targetUserId, 64);
      const newPin = String(payload.newPin || '').trim();
      if (!isSafeIdentifier(targetUserId)) {
        throw new Error('מזהה המשתמש אינו תקין.');
      }
      if (newPin.length < 4 || newPin.length > 24) {
        throw new Error('קוד PIN / סיסמה חייבים להכיל בין 4 ל-24 תווים.');
      }
      const user = findManagedUser(store, targetUserId);
      if (!user) throw new Error('החשבון לא נמצא במאגר.');
      user.pin = newPin;
      user.updatedAt = new Date().toISOString();
      writeLocalStore(store);
      logSecurityEvent('PIN_CHANGED', admin.userId, `עודכנה סיסמה לחשבון ${user.userId}`, 'info');
      return user as T;
    }

    case 'upsertUser': {
      const admin = assertAdmin(store, String(payload.adminId || ''), String(payload.adminPin || ''));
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
        logSecurityEvent('INVALID_INPUT_BLOCKED', admin.userId, `נחסמו ראשי תיבות לא תקינים למשתמש ${targetUserId}`, 'warning');
        throw new Error('ראשי תיבות מוגבלים לעד 5 תווים (אותיות עבריות/אנגליות, נקודה או גרשיים בלבד — ללא שם מלא).');
      }

      const existing = findManagedUser(store, targetUserId);
      if (existing) {
        if (existing.isProtected && !active) {
          throw new Error('לא ניתן להשבית את חשבון האדמין הראשי (oriyayo007).');
        }
        if (existing.isProtected && role !== 'אדמין') {
          throw new Error('לא ניתן להסיר הרשאת אדמין מחשבון oriyayo007.');
        }
        existing.role = role;
        existing.unitCode = unitCode;
        existing.label = label;
        existing.active = active;
        if (hasInitialsField) {
          existing.initials = initials || undefined;
        }
        if (pin) {
          if (pin.length < 4 || pin.length > 24) throw new Error('קוד PIN חייב להכיל בין 4 ל-24 תווים.');
          existing.pin = pin;
        }
        existing.updatedAt = new Date().toISOString();
        writeLocalStore(store);
        logSecurityEvent('USER_MODIFIED', admin.userId, `עודכן חשבון ${existing.userId} (${role})`, 'info');
        return existing as T;
      }

      if (pin.length < 4 || pin.length > 24) {
        throw new Error('ליצירת חשבון חדש יש להזין קוד PIN באורך 4–24 תווים.');
      }
      const created: ManagedUser = {
        userId: targetUserId,
        pin,
        role,
        unitCode,
        label,
        active,
        initials: initials || undefined,
        updatedAt: new Date().toISOString(),
      };
      store.users.push(created);
      writeLocalStore(store);
      logSecurityEvent('USER_MODIFIED', admin.userId, `נוצר חשבון חדש ${created.userId} (${role})`, 'info');
      return created as T;
    }

    case 'deleteUser': {
      const admin = assertAdmin(store, String(payload.adminId || ''), String(payload.adminPin || ''));
      const targetUserId = sanitizePlainText(payload.targetUserId, 64);
      const key = normalizeUserKey(targetUserId);
      const idx = store.users.findIndex((u) => normalizeUserKey(u.userId) === key);
      if (idx === -1) throw new Error('החשבון לא נמצא.');
      if (store.users[idx].isProtected) {
        logSecurityEvent('ACCESS_DENIED', admin.userId, 'נחסם ניסיון מחיקת חשבון מוגן', 'critical');
        throw new Error('לא ניתן למחוק את חשבון האדמין הראשי (oriyayo007).');
      }
      const deletedId = store.users[idx].userId;
      store.users.splice(idx, 1);
      writeLocalStore(store);
      logSecurityEvent('USER_DELETED', admin.userId, `נמחק חשבון ${deletedId}`, 'warning');
      return { deleted: targetUserId } as T;
    }

    case 'submitRequest': {
      const caller = assertAuthenticated(store, String(payload.userId || ''), String(payload.pin || ''));
      const soldierId = sanitizePlainText(payload.soldierId, 40).toUpperCase();
      if (!soldierId) throw new Error('חסר מזהה חייל.');
      if (
        caller.role === 'חייל' &&
        normalizeUserKey(caller.userId) !== normalizeUserKey(soldierId)
      ) {
        logSecurityEvent('ACCESS_DENIED', caller.userId, `נחסמה פתיחת בקשה עבור חייל אחר (${soldierId})`, 'warning');
        throw new Error('חייל רשאי להגיש בקשה עבור המזהה האישי שלו בלבד.');
      }

      const channel: InputChannel = ALLOWED_CHANNELS.includes(payload.channel as InputChannel)
        ? (payload.channel as InputChannel)
        : 'WebForm';
      const requestType: RequestType = ALLOWED_REQUEST_TYPES.includes(payload.requestType as RequestType)
        ? (payload.requestType as RequestType)
        : 'שגרה';
      const constraints = sanitizePlainText(payload.constraints, 280) || 'ללא אילוצים';

      const num = Math.floor(104220 + Math.random() * 89000);
      const reqId = `REQ-${num}`;
      const record: RequestRecord = {
        מזהה_בקשה: reqId,
        מזהה_חייל: soldierId,
        תאריך_בקשה: new Date().toISOString(),
        ערוץ_קלט: channel,
        סוג_בקשה: requestType,
        אילוצי_זמינות: constraints,
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      };
      store.requests.unshift(record);

      const cmdId = commanderIdForSoldier(soldierId);
      const soldierUnit = parseUnitId(soldierId);
      const medicTarget = soldierUnit.isValid
        ? `${soldierUnit.battalion}${soldierUnit.company || ''}H`
        : '12H';
      store.webhookLog.unshift({
        id: `WH-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString(),
        targetId: requestType === 'דחוף' ? medicTarget : cmdId,
        targetRole: requestType === 'דחוף' ? 'חופל' : 'מפקד_ישיר',
        type: requestType === 'דחוף' ? 'URGENT_ALERT' : 'APPROVAL_NEEDED',
        message: `בקשת מפגש חופ"ל (${requestType}) מחייל ${soldierId}. אילוצים: ${constraints}. לאישור אוטומטי השב: אשר ${reqId}`,
      });
      trimWebhookLog(store);

      writeLocalStore(store);
      return { reqId } as T;
    }

    case 'approveRequest': {
      const caller = assertAuthenticated(store, String(payload.userId || ''), String(payload.pin || ''), [
        'מפקד_ישיר',
        'ממ',
        'מפ',
        'חופל',
        'אדמין',
      ]);
      const reqId = sanitizePlainText(payload.reqId, 40);
      const requestedSlotId = payload.slotId ? sanitizePlainText(payload.slotId, 40) : '';
      const req = store.requests.find((r) => r.מזהה_בקשה === reqId);
      if (!req) throw new Error('הבקשה לא נמצאה');
      if (req.סטטוס_אישור_מפקד !== 'ממתין') {
        throw new Error('לא ניתן לאשר בקשה שכבר טופלה.');
      }
      if (!isWithinCommanderScope(caller.userId, req.מזהה_חייל, caller.role, caller.unitCode)) {
        logSecurityEvent('ACCESS_DENIED', caller.userId, `נחסם אישור בקשה מחוץ לגזרה (${reqId})`, 'warning');
        throw new Error('אין הרשאה לאשר בקשה מחוץ למסגרת שלך.');
      }

      const slot = requestedSlotId
        ? store.slots.find((s) => s.id === requestedSlotId && s.status === 'פנוי')
        : store.slots
            .filter((s) => s.status === 'פנוי')
            .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))[0];

      if (!slot) {
        throw new Error('אין סלוטים פנויים לשיבוץ. יש לבקש מהחופ"ל לפתוח סלוט חדש.');
      }

      slot.status = 'משובץ';
      slot.assignedReqId = req.מזהה_בקשה;
      slot.assignedSoldierId = req.מזהה_חייל;

      req.סטטוס_אישור_מפקד = 'אושר';
      req.מזהה_סלוט_משובץ = `${slot.id} (${slot.date} ${slot.startTime})`;

      store.webhookLog.unshift({
        id: `WH-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString(),
        targetId: req.מזהה_חייל,
        targetRole: 'אחראי_תורנויות',
        type: 'ASSIGNED',
        message: `בקשה ${req.מזהה_בקשה} (${req.מזהה_חייל}) אושרה ושובצה לתאריך ${slot.date} בשעה ${slot.startTime}–${slot.endTime}. החלון נחסם לתורנויות.`,
      });
      trimWebhookLog(store);

      writeLocalStore(store);
      return {
        slotDate: slot.date,
        slotTime: `${slot.startTime}–${slot.endTime}`,
        slotId: slot.id,
      } as T;
    }

    case 'rejectRequest': {
      const caller = assertAuthenticated(store, String(payload.userId || ''), String(payload.pin || ''), [
        'מפקד_ישיר',
        'ממ',
        'מפ',
        'חופל',
        'אדמין',
      ]);
      const reqId = sanitizePlainText(payload.reqId, 40);
      const req = store.requests.find((r) => r.מזהה_בקשה === reqId);
      if (!req) throw new Error('הבקשה לא נמצאה');
      if (req.סטטוס_אישור_מפקד !== 'ממתין') {
        throw new Error('לא ניתן לדחות בקשה שכבר טופלה.');
      }
      if (!isWithinCommanderScope(caller.userId, req.מזהה_חייל, caller.role, caller.unitCode)) {
        logSecurityEvent('ACCESS_DENIED', caller.userId, `נחסמה דחיית בקשה מחוץ לגזרה (${reqId})`, 'warning');
        throw new Error('אין הרשאה לדחות בקשה מחוץ למסגרת שלך.');
      }
      req.סטטוס_אישור_מפקד = 'נדחה';
      writeLocalStore(store);
      return { ok: true } as T;
    }

    case 'addAvailabilitySlot': {
      assertAuthenticated(store, String(payload.userId || ''), String(payload.pin || ''), [
        'חופל',
        'אדמין',
      ]);
      const date = String(payload.date || '').trim();
      const startTime = String(payload.startTime || '').trim();
      const endTime = String(payload.endTime || '').trim();
      if (!isValidDateYMD(date) || !isValidTimeHM(startTime) || !isValidTimeHM(endTime)) {
        throw new Error('יש למלא תאריך ושעות תקינים.');
      }
      if (endTime <= startTime) {
        throw new Error('שעת הסיום חייבת להיות מאוחרת משעת ההתחלה');
      }
      const newSlot: AvailabilitySlot = {
        id: nextSlotId(store.slots),
        date,
        startTime,
        endTime,
        status: 'פנוי',
      };
      store.slots.push(newSlot);
      store.slots.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
      writeLocalStore(store);
      return newSlot as T;
    }

    case 'deleteSlot': {
      assertAuthenticated(store, String(payload.userId || ''), String(payload.pin || ''), [
        'חופל',
        'אדמין',
      ]);
      const slotId = sanitizePlainText(payload.slotId, 40);
      const idx = store.slots.findIndex((s) => s.id === slotId && s.status === 'פנוי');
      if (idx === -1) throw new Error('ניתן למחוק רק סלוטים פנויים');
      store.slots.splice(idx, 1);
      writeLocalStore(store);
      return { deleted: slotId } as T;
    }

    case 'updateFollowUp': {
      const caller = assertAuthenticated(store, String(payload.userId || ''), String(payload.pin || ''), [
        'חופל',
        'אדמין',
      ]);
      const soldierId = sanitizePlainText(payload.soldierId, 40).toUpperCase();
      if (!soldierId) throw new Error('חסר מזהה חייל.');
      if (!isWithinCommanderScope(caller.userId, soldierId, caller.role, caller.unitCode)) {
        logSecurityEvent('ACCESS_DENIED', caller.userId, `נחסם עדכון מעקב מחוץ לגזרה (${soldierId})`, 'warning');
        throw new Error('אין הרשאה לעדכן מעקב עבור חייל מחוץ למסגרת שלך.');
      }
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
        if (Number.isNaN(parsedDate.getTime())) {
          throw new Error('מועד התור הקבוע אינו תקין.');
        }
        isoAppt = parsedDate.toISOString();
      }

      const { deadline14Days, deadline48Hours } = computeDeadlines(status, isoAppt);

      const existing = store.tracking.find((t) => t.מזהה_חייל === soldierId);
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

      if (existing) {
        Object.assign(existing, nextRecord);
      } else {
        store.tracking.unshift(nextRecord);
      }

      if (isoAppt) {
        store.webhookLog.unshift({
          id: `WH-${Date.now().toString().slice(-4)}`,
          timestamp: new Date().toISOString(),
          targetId: commanderIdForSoldier(soldierId),
          targetRole: 'אחראי_תורנויות',
          type: 'DUTY_BLOCKED',
          message: `חסימת תורנות: לחייל ${soldierId} נקבע מועד רפואי נעול בתאריך ${formatHebrewDateTime(isoAppt)}. אין לשנות מועד ללא אישור רפואי.`,
        });
        trimWebhookLog(store);
      } else if (deadline14Days) {
        store.webhookLog.unshift({
          id: `WH-${Date.now().toString().slice(-4)}`,
          timestamp: new Date().toISOString(),
          targetId: commanderIdForSoldier(soldierId),
          targetRole: 'חופל',
          type: 'REMINDER_14D',
          message: `נפתחה הפניה לחייל ${soldierId} ללא מועד קבוע. יעד גג לביצוע (14 יום): ${formatHebrewDateTime(deadline14Days)}.`,
        });
        trimWebhookLog(store);
      }

      writeLocalStore(store);
      return nextRecord as T;
    }

    case 'exportMilitary': {
      const caller = assertAuthenticated(store, String(payload.userId || ''), String(payload.pin || ''), [
        'חופל',
        'אדמין',
      ]);
      const format = ((payload.format as ExportFormat) || 'COPY').toUpperCase() as ExportFormat;
      const visibleTracking = store.tracking.filter((t) =>
        isWithinCommanderScope(caller.userId, t.מזהה_חייל, caller.role, caller.unitCode)
      );

      const initialsMap = buildScopedInitialsMap(store, caller);
      const headers = [
        'מזהה_חייל',
        'ראשי_תיבות',
        'גדוד',
        'פלוגה',
        'מחלקה',
        'סטטוס_טיפול',
        'מועד_תור_קבוע',
        'דחיפות',
        'יעד_14_יום',
        'ממצאים_48_שעות',
        'הערה_מנהלתית',
      ];
      const rows = visibleTracking.map((t) => {
        const u = parseUnitId(t.מזהה_חייל);
        const init = initialsMap[t.מזהה_חייל.trim().toUpperCase()] || '';
        return [
          t.מזהה_חייל,
          init,
          u.battalion ? `G${u.battalion}` : '',
          u.company ? `P${u.company}` : '',
          u.platoon ? `M${u.platoon}` : '',
          t.סטטוס_טיפול,
          t.מועד_תור_קבוע ? formatHebrewDateTime(t.מועד_תור_קבוע) : '',
          t.דרגת_דחיפות,
          t.יעד_גג_14_יום ? formatHebrewDateTime(t.יעד_גג_14_יום) : '',
          t.יעד_החזרת_ממצאים_48_שעות ? formatHebrewDateTime(t.יעד_החזרת_ממצאים_48_שעות) : '',
          sanitizePlainText(t.הערה_מנהלתית, 280),
        ];
      });

      if (format === 'CSV') {
        const csvLines = [
          headers.map((h) => `"${sanitizeCsvCell(h)}"`).join(','),
          ...rows.map((r) => r.map((c) => `"${sanitizeCsvCell(c)}"`).join(',')),
        ];
        return ('\uFEFF' + csvLines.join('\n')) as T;
      }
      if (format === 'TSV') {
        const tsvLines = [
          headers.map((h) => sanitizeCsvCell(h)).join('\t'),
          ...rows.map((r) => r.map((c) => sanitizeCsvCell(c)).join('\t')),
        ];
        return tsvLines.join('\n') as T;
      }

      const summaryLines = [
        `דוח סוף יום חופ"ל (בלמ"ס — טופס 102) | ${new Date().toLocaleDateString('he-IL')}`,
        `מסגרת: ${caller.unitCode === 'ALL' || !caller.unitCode ? 'כלל היחידה' : caller.unitCode}`,
        `סה"כ רשומות מעקב פעילות: ${visibleTracking.filter((t) => t.סטטוס_טיפול !== 'סגור').length}`,
        '----------------------------------------',
        ...rows.map((r) => {
          const idLabel = r[1] ? `${r[0]} · ${r[1]}` : r[0];
          const unitLabel = [r[2], r[3], r[4]].filter(Boolean).join('');
          return `${sanitizeCsvCell(idLabel)} (${unitLabel}) | ${r[5]} | דחיפות: ${r[7]}${r[6] ? ` | תור קבוע: ${r[6]}` : ''}${r[8] ? ` | יעד 14 יום: ${r[8]}` : ''}${r[9] ? ` | ממצאים 48 ש׳: ${r[9]}` : ''}${r[10] ? ` | הערה: ${r[10]}` : ''}`;
        }),
      ];
      return summaryLines.join('\n') as T;
    }

    case 'resetUnitData': {
      const admin = assertAdmin(store, String(payload.adminId || payload.userId || ''), String(payload.adminPin || payload.pin || ''));
      const rawUnit = sanitizePlainText(payload.unitCode, 24).toUpperCase();
      if (!rawUnit || rawUnit === 'ALL' || !parseUnitId(rawUnit).isValid) {
        logSecurityEvent('INVALID_INPUT_BLOCKED', admin.userId, `נחסם ניסיון איפוס למסגרת לא תקינה (${rawUnit || 'ריק'})`, 'warning');
        throw new Error('יש לבחור מסגרת ספציפית תקינה (לא ניתן לאפס ALL).');
      }
      const confirmUnit = sanitizePlainText(payload.confirmUnitCode, 24).toUpperCase();
      if (confirmUnit !== rawUnit) {
        throw new Error(`לאימות האיפוס יש להקליד בדיוק את קוד המסגרת (${rawUnit}).`);
      }

      const rawAction = String(payload.soldierAction || 'reset_pins');
      const soldierAction: UnitSoldierResetAction =
        rawAction === 'delete' || rawAction === 'disable' ? rawAction : 'reset_pins';

      const prevReqCount = store.requests.length;
      store.requests = store.requests.filter((r) => !matchesUnitScopeCode(r.מזהה_חייל, rawUnit));
      const deletedRequests = prevReqCount - store.requests.length;

      const prevTrackCount = store.tracking.length;
      store.tracking = store.tracking.filter((t) => !matchesUnitScopeCode(t.מזהה_חייל, rawUnit));
      const deletedTracking = prevTrackCount - store.tracking.length;

      let releasedSlots = 0;
      store.slots.forEach((s) => {
        if (s.status === 'משובץ' && matchesUnitScopeCode(s.assignedSoldierId, rawUnit)) {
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
          const inUnit = matchesUnitScopeCode(u.unitCode, rawUnit) || matchesUnitScopeCode(u.userId, rawUnit);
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
          const inUnit = matchesUnitScopeCode(u.unitCode, rawUnit) || matchesUnitScopeCode(u.userId, rawUnit);
          if (!inUnit) return;
          if (u.isProtected || u.role === 'אדמין') {
            protectedSkipped += 1;
            return;
          }
          if (u.role !== 'חייל') return;
          if (soldierAction === 'disable') {
            u.active = false;
            u.updatedAt = now;
            affectedUsers += 1;
          } else {
            u.initials = undefined;
            u.pin = generateSecurePin(6);
            u.active = true;
            u.updatedAt = now;
            affectedUsers += 1;
          }
        });
      }

      writeLocalStore(store);

      const actionLabel =
        soldierAction === 'delete'
          ? 'מחיקת חשבונות חיילים'
          : soldierAction === 'disable'
          ? 'השבתת חשבונות חיילים'
          : 'ניקוי ראשי תיבות ואיפוס PIN לחיילים';

      logSecurityEvent(
        'UNIT_RESET',
        admin.userId,
        `איפוס מסגרת ${rawUnit}: ${deletedRequests} בקשות, ${deletedTracking} מעקבים, ${releasedSlots} סלוטים שוחררו, ${affectedUsers} חיילים (${actionLabel})`,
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
      throw new Error(`פעולה לא מוכרת: ${action}`);
  }
}

export async function callBackend<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {},
  overrideConfig?: BackendConfig
): Promise<T> {
  const config = overrideConfig || loadBackendConfig();

  if (config.mode === 'local' || !config.scriptUrl.trim()) {
    await new Promise((r) => setTimeout(r, 120));
    return localDispatch<T>(action, payload);
  }

  if (!isAllowedScriptUrl(config.scriptUrl)) {
    throw new Error('כתובת השרת (SCRIPT_URL) אינה מאושרת. נדרשת כתובת Google Apps Script תקנית.');
  }

  let response: Response;
  try {
    response = await fetch(config.scriptUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    if (rawMsg === 'Failed to fetch' || err instanceof TypeError) {
      throw new Error(
        'לא ניתן להתחבר ל-Google Apps Script (חסימת CORS או שגיאת פריסה). יש לוודא שב-Code.gs קיימת הפונקציה doPost(e), שהפריסה הוגדרה כ-New version ושההרשאה היא Anyone.'
      );
    }
    throw err;
  }

  if (!response.ok) {
    throw new Error(`שגיאת שרת (${response.status})`);
  }

  const rawText = await response.text();
  if (rawText.includes('Script function not found: doPost')) {
    throw new Error(
      'ב-Apps Script חסרה הפונקציה doPost. הדבק את קוד Code.gs המלא ובצע Deploy → Manage deployments → Edit → New version.'
    );
  }

  let json: { ok: boolean; data?: T; error?: string };
  try {
    json = JSON.parse(rawText) as { ok: boolean; data?: T; error?: string };
  } catch {
    throw new Error(
      'השרת החזיר תגובת HTML במקום JSON. יש לוודא שהגישה בפריסת Apps Script היא Anyone ושבוצע Deploy לגרסה חדשה.'
    );
  }

  if (!json.ok) {
    throw new Error(json.error || 'שגיאת תקשורת מול Google Apps Script');
  }
  return json.data as T;
}

export function getApprovalLabelColor(status: ApprovalStatus): string {
  if (status === 'אושר') return 'text-[#15803D]';
  if (status === 'נדחה') return 'text-[#B91C1C]';
  return 'text-[#B45309]';
}

export function restoreLocalFromSnapshot(data: {
  users?: ManagedUser[];
  requests?: RequestRecord[];
  tracking?: TrackingRecord[];
  slots?: AvailabilitySlot[];
  webhookLog?: WebhookEvent[];
}): void {
  const current = readLocalStore();

  const mergedUsers =
    Array.isArray(data.users) && data.users.length > 0
      ? data.users
          .filter((incoming) => incoming && isSafeIdentifier(String(incoming.userId || '')) && isValidRole(incoming.role))
          .map((incoming) => {
            if (incoming.pin === '[REDACTED]') {
              const existing = findManagedUser(current, incoming.userId);
              return existing ? { ...incoming, pin: existing.pin } : { ...incoming, active: false, pin: '' };
            }
            return {
              ...incoming,
              userId: sanitizePlainText(incoming.userId, 64),
              label: sanitizePlainText(incoming.label || incoming.userId, 80),
              unitCode: sanitizePlainText(incoming.unitCode || 'ALL', 24).toUpperCase(),
              initials: isValidInitials(incoming.initials)
                ? sanitizeInitials(incoming.initials) || undefined
                : undefined,
            };
          })
      : current.users;

  // Ensure protected admin account always remains intact
  const hasAdmin = mergedUsers.some((u) => u.role === 'אדמין');
  if (!hasAdmin) {
    const existingAdmin = current.users.find((u) => u.isProtected);
    if (existingAdmin) mergedUsers.unshift(existingAdmin);
  }

  writeLocalStore({
    users: mergedUsers,
    requests: Array.isArray(data.requests) ? data.requests.slice(0, 5000) : current.requests,
    tracking: Array.isArray(data.tracking) ? data.tracking.slice(0, 5000) : current.tracking,
    slots: Array.isArray(data.slots) ? data.slots.slice(0, 2000) : current.slots,
    webhookLog: Array.isArray(data.webhookLog)
      ? data.webhookLog.slice(0, MAX_WEBHOOK_LOG)
      : current.webhookLog,
  });
}
