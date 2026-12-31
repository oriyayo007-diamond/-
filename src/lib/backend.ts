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
  UrgencyLevel,
  UserRole,
  WebhookEvent,
} from '../types';
import { computeDeadlines, formatHebrewDateTime } from './dateUtils';
import {
  commanderIdForSoldier,
  isWithinCommanderScope,
  parseUnitId,
} from './unitUtils';

const CONFIG_KEY = 'hofel_backend_config_v1';
const STORE_KEY = 'hofel_local_store_v3';

declare global {
  interface Window {
    HOFEL_CONFIG?: {
      scriptUrl?: string;
    };
  }
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    userId: 'Chief Hopelet',
    pin: '9999',
    role: 'אדמין',
    unitCode: 'ALL',
    label: 'Chief Hopelet · אדמין',
    scopeNote: 'הרשאות ADMIN מלאות — כלל הגדודים, חופ"לים וניהול סיסמאות',
  },
  {
    userId: 'MEDIC-01',
    pin: '5501',
    role: 'חופל',
    unitCode: 'ALL',
    label: 'חופ"לים 1–10 · MEDIC-01',
    scopeNote: 'חשבונות חופ"ל מוכנים: MEDIC-01 עד MEDIC-10 (PIN 5501–5510)',
  },
  {
    userId: 'G1P1-MP',
    pin: '4444',
    role: 'מפ',
    unitCode: 'G1P1',
    label: 'מ"פ · G1P1',
    scopeNote: 'גדוד 1 · פלוגה 1 (כל המחלקות M1–M5)',
  },
  {
    userId: 'G1P1M1-CMD',
    pin: '2222',
    role: 'מפקד_ישיר',
    unitCode: 'G1P1M1',
    label: 'מפקד ישיר · G1P1M1',
    scopeNote: 'חיילי G1P1M1 בלבד',
  },
  {
    userId: 'G1P1M1-04',
    pin: '1111',
    role: 'חייל',
    unitCode: 'G1P1M1',
    label: 'חייל · G1P1M1',
    scopeNote: 'גדוד 1 · פלוגה 1 · מחלקה 1 (צפייה והגשה אישית)',
  },
  {
    userId: 'G1-DUTY',
    pin: '6666',
    role: 'אחראי_תורנויות',
    unitCode: 'G1',
    label: 'אחראי תורנויות · G1',
    scopeNote: 'תצוגת חסימות זמן בלבד לכל גדוד 1',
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
  const medics: ManagedUser[] = Array.from({ length: 10 }, (_, idx) => {
    const num = idx + 1;
    const padded = String(num).padStart(2, '0');
    return {
      userId: `MEDIC-${padded}`,
      pin: `55${padded}`,
      role: 'חופל',
      unitCode: 'ALL',
      label: `חופ"ל ${num}`,
      active: true,
      updatedAt: now,
    };
  });

  return [
    {
      userId: 'Chief Hopelet',
      pin: '9999',
      role: 'אדמין',
      unitCode: 'ALL',
      label: 'בעלת החשבון (Admin מלא)',
      active: true,
      isProtected: true,
      updatedAt: now,
    },
    ...medics,
    {
      userId: 'G1-MEDIC',
      pin: '5555',
      role: 'חופל',
      unitCode: 'G1',
      label: 'חופ"ל גדוד 1',
      active: true,
      updatedAt: now,
    },
    {
      userId: 'G1-DUTY',
      pin: '6666',
      role: 'אחראי_תורנויות',
      unitCode: 'G1',
      label: 'אחראי תורנויות גדוד 1',
      active: true,
      updatedAt: now,
    },
    {
      userId: 'G1P1-MP',
      pin: '4444',
      role: 'מפ',
      unitCode: 'G1P1',
      label: 'מ"פ פלוגה 1 גדוד 1',
      active: true,
      updatedAt: now,
    },
    {
      userId: 'G1P1M2-MM',
      pin: '3333',
      role: 'ממ',
      unitCode: 'G1P1M2',
      label: 'מ"מ מחלקה 2 פלוגה 1',
      active: true,
      updatedAt: now,
    },
    {
      userId: 'G1P1M1-CMD',
      pin: '2222',
      role: 'מפקד_ישיר',
      unitCode: 'G1P1M1',
      label: 'מפקד ישיר מחלקה 1',
      active: true,
      updatedAt: now,
    },
    {
      userId: 'G1P1M1-04',
      pin: '1111',
      role: 'חייל',
      unitCode: 'G1P1M1',
      label: 'חייל G1P1M1-04',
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
        מזהה_חייל: 'G1P1M1-04',
        תאריך_בקשה: isoOffsetDays(0, 8, 15),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'פנוי אחרי השעה 13:00',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104198',
        מזהה_חייל: 'G1P1M1-07',
        תאריך_בקשה: isoOffsetDays(0, 7, 40),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'דחוף',
        אילוצי_זמינות: 'זמין מיידית (ללא שמירה עד 12:00)',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104182',
        מזהה_חייל: 'G1P1M2-09',
        תאריך_בקשה: isoOffsetDays(-1, 16, 20),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'זמין בשעות הבוקר',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-01 (${dateYMD(0)} 09:30)`,
      },
      {
        מזהה_בקשה: 'REQ-104190',
        מזהה_חייל: 'G1P2M3-03',
        תאריך_בקשה: isoOffsetDays(0, 9, 5),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'לא בזמן אימון בוקר',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104175',
        מזהה_חייל: 'G1P4M5-11',
        תאריך_בקשה: isoOffsetDays(-2, 11, 10),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'פנוי יום ג׳',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-02 (${dateYMD(1)} 10:00)`,
      },
      {
        מזהה_בקשה: 'REQ-104215',
        מזהה_חייל: 'G2P3M4-02',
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
        מזהה_חייל: 'G1P1M1-04',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(3, 11, 30),
        דרגת_דחיפות: 'בינונית',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(5, 11, 30),
        הערה_מנהלתית: 'נדרשת הסעה הלוך-חזור (מועד קבוע)',
        עודכן_לאחרונה: isoOffsetDays(-1, 14, 0),
      },
      {
        מזהה_חייל: 'G1P1M2-09',
        סטטוס_טיפול: 'מעקב_חופל',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'רגילה',
        יעד_גג_14_יום: isoOffsetDays(1, 18, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'מעקב מנהלתי והערכת המשך (ימי ב׳)',
        עודכן_לאחרונה: isoOffsetDays(-12, 10, 0),
      },
      {
        מזהה_חייל: 'G1P2M3-03',
        סטטוס_טיפול: 'רופא_יחידה',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: isoOffsetDays(6, 17, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'ממתין לשיבוץ רופא יחידה — ללא חריגת 14 יום',
        עודכן_לאחרונה: isoOffsetDays(-8, 12, 0),
      },
      {
        מזהה_חייל: 'G1P4M5-11',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(1, 8, 45),
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(3, 8, 45),
        הערה_מנהלתית: 'מועד חיצוני נעול — אין לשבץ לתורנות באותו בוקר',
        עודכן_לאחרונה: isoOffsetDays(-2, 15, 30),
      },
      {
        מזהה_חייל: 'G3P5M1-06',
        סטטוס_טיפול: 'מעקב_חופל',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'בינונית',
        יעד_גג_14_יום: isoOffsetDays(9, 16, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'תזכורת שבועית מול מ"פ G3P5',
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
        assignedSoldierId: 'G1P1M2-09',
      },
      {
        id: 'SLT-02',
        date: dateYMD(1),
        startTime: '10:00',
        endTime: '10:30',
        status: 'משובץ',
        assignedReqId: 'REQ-104175',
        assignedSoldierId: 'G1P4M5-11',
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
        targetId: 'G1P1M1-CMD',
        targetRole: 'מפקד_ישיר',
        type: 'APPROVAL_NEEDED',
        message:
          'בקשת מפגש חופ"ל (שגרה) מחייל G1P1M1-04. אילוצים: פנוי אחרי השעה 13:00. לאישור אוטומטי השב: אשר REQ-104201',
      },
      {
        id: 'WH-002',
        timestamp: isoOffsetDays(0, 7, 41),
        targetId: 'MEDIC-01',
        targetRole: 'חופל',
        type: 'URGENT_ALERT',
        message:
          'התראה דחופה: בקשת מפגש חופ"ל מחייל G1P1M1-07 (REQ-104198). ממתין לאישור מפקד ישיר G1P1M1-CMD.',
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
  try {
    const saved = localStorage.getItem(CONFIG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as BackendConfig;
      if (parsed.mode === 'live' && parsed.scriptUrl) {
        return parsed;
      }
      return {
        mode: parsed.mode || 'local',
        scriptUrl: parsed.scriptUrl || '',
      };
    }
  } catch {
    // ignore storage errors
  }

  const injectedUrl =
    (typeof window !== 'undefined' && window.HOFEL_CONFIG?.scriptUrl) ||
    import.meta.env.VITE_SCRIPT_URL ||
    '';

  if (injectedUrl && injectedUrl.startsWith('http')) {
    return { mode: 'live', scriptUrl: injectedUrl };
  }

  return { mode: 'local', scriptUrl: '' };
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

function resolveAccount(store: LocalStore, userId: string, pin: string): ManagedUser | null {
  const cleanPin = pin.trim();
  const managed = findManagedUser(store, userId);

  if (managed) {
    if (!managed.active) {
      throw new Error('חשבון זה הושבת על ידי האדמין (Chief Hopelet).');
    }
    if (managed.pin !== cleanPin) {
      return null;
    }
    return managed;
  }

  // Dynamic local-mode login for unmanaged G[1-3]P[1-5]M[1-5] codes
  const parsed = parseUnitId(userId);
  if (!parsed.isValid) return null;

  const suffix = (parsed.suffix || '').toUpperCase();
  if (suffix === 'CMD' && cleanPin === '2222') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'מפקד_ישיר',
      unitCode: parsed.unitPrefix,
      label: `מפקד ישיר · ${parsed.unitPrefix}`,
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
  if (suffix === 'MEDIC' && cleanPin === '5555') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'חופל',
      unitCode: parsed.unitPrefix,
      label: `חופ"ל · ${parsed.unitPrefix}`,
      active: true,
    };
  }
  if (suffix === 'DUTY' && cleanPin === '6666') {
    return {
      userId: parsed.normalized,
      pin: cleanPin,
      role: 'אחראי_תורנויות',
      unitCode: parsed.unitPrefix,
      label: `אחראי תורנויות · ${parsed.unitPrefix}`,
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
  if (!account || !account.active || account.pin !== pin.trim() || account.role !== 'אדמין') {
    throw new Error('אין הרשאת אדמין (נדרש חשבון Chief Hopelet).');
  }
  return account;
}

function localDispatch<T>(action: string, payload: Record<string, unknown>): T {
  const store = readLocalStore();

  switch (action) {
    case 'loginAndFetch': {
      const userId = String(payload.userId || '').trim();
      const pin = String(payload.pin || '').trim();
      const account = resolveAccount(store, userId, pin);
      if (!account) {
        throw new Error(
          'מזהה או קוד PIN שגויים. (אדמין: Chief Hopelet · חופ"לים: MEDIC-01..10 · יחידות: G#P#M#)'
        );
      }

      if (account.role === 'אחראי_תורנויות') {
        const result: DashboardData = {
          role: account.role,
          requests: [],
          tracking: [],
          blockedDuties: buildBlockedDuties(store, account.userId, account.role, account.unitCode),
        };
        return result as T;
      }

      const requests = store.requests.filter((r) =>
        isWithinCommanderScope(account.userId, r.מזהה_חייל, account.role, account.unitCode)
      );
      const tracking = store.tracking.filter((t) =>
        isWithinCommanderScope(account.userId, t.מזהה_חייל, account.role, account.unitCode)
      );

      const result: DashboardData = {
        role: account.role,
        requests,
        tracking,
        blockedDuties: buildBlockedDuties(store, account.userId, account.role, account.unitCode),
        slots:
          account.role === 'אדמין' ||
          account.role === 'חופל' ||
          account.role === 'מפקד_ישיר' ||
          account.role === 'ממ' ||
          account.role === 'מפ'
            ? store.slots
            : undefined,
      };
      return result as T;
    }

    case 'listUsers': {
      assertAdmin(store, String(payload.userId || ''), String(payload.pin || ''));
      return [...store.users] as T;
    }

    case 'setUserPin': {
      assertAdmin(store, String(payload.adminId || payload.userId || ''), String(payload.adminPin || payload.pin || ''));
      const targetUserId = String(payload.targetUserId || '').trim();
      const newPin = String(payload.newPin || '').trim();
      if (newPin.length < 4) {
        throw new Error('קוד PIN / סיסמה חייבים להכיל לפחות 4 תווים.');
      }
      const user = findManagedUser(store, targetUserId);
      if (!user) throw new Error('החשבון לא נמצא במאגר.');
      user.pin = newPin;
      user.updatedAt = new Date().toISOString();
      writeLocalStore(store);
      return user as T;
    }

    case 'upsertUser': {
      assertAdmin(store, String(payload.adminId || ''), String(payload.adminPin || ''));
      const targetUserId = String(payload.targetUserId || '').trim();
      const role = (payload.role as UserRole) || 'חייל';
      const unitCode = String(payload.unitCode || 'ALL').trim().toUpperCase() || 'ALL';
      const label = String(payload.label || targetUserId).trim();
      const active = payload.active !== undefined ? Boolean(payload.active) : true;
      const pin = String(payload.newPin || '').trim();

      if (!targetUserId) throw new Error('יש להזין מזהה משתמש.');

      const existing = findManagedUser(store, targetUserId);
      if (existing) {
        if (existing.isProtected && !active) {
          throw new Error('לא ניתן להשבית את חשבון האדמין הראשי (Chief Hopelet).');
        }
        if (existing.isProtected && role !== 'אדמין') {
          throw new Error('לא ניתן להסיר הרשאת אדמין מחשבון Chief Hopelet.');
        }
        existing.role = role;
        existing.unitCode = unitCode;
        existing.label = label;
        existing.active = active;
        if (pin) {
          if (pin.length < 4) throw new Error('קוד PIN חייב להכיל לפחות 4 תווים.');
          existing.pin = pin;
        }
        existing.updatedAt = new Date().toISOString();
        writeLocalStore(store);
        return existing as T;
      }

      if (pin.length < 4) {
        throw new Error('ליצירת חשבון חדש יש להזין קוד PIN באורך 4 תווים לפחות.');
      }
      const created: ManagedUser = {
        userId: targetUserId,
        pin,
        role,
        unitCode,
        label,
        active,
        updatedAt: new Date().toISOString(),
      };
      store.users.push(created);
      writeLocalStore(store);
      return created as T;
    }

    case 'deleteUser': {
      assertAdmin(store, String(payload.adminId || ''), String(payload.adminPin || ''));
      const targetUserId = String(payload.targetUserId || '').trim();
      const key = normalizeUserKey(targetUserId);
      const idx = store.users.findIndex((u) => normalizeUserKey(u.userId) === key);
      if (idx === -1) throw new Error('החשבון לא נמצא.');
      if (store.users[idx].isProtected) {
        throw new Error('לא ניתן למחוק את חשבון האדמין הראשי (Chief Hopelet).');
      }
      store.users.splice(idx, 1);
      writeLocalStore(store);
      return { deleted: targetUserId } as T;
    }

    case 'submitRequest': {
      const soldierId = String(payload.soldierId || '').trim().toUpperCase();
      const channel = (payload.channel as InputChannel) || 'WebForm';
      const requestType = (payload.requestType as RequestType) || 'שגרה';
      const constraints = String(payload.constraints || '').trim() || 'ללא אילוצים';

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
      store.webhookLog.unshift({
        id: `WH-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString(),
        targetId: requestType === 'דחוף' ? 'MEDIC-01' : cmdId,
        targetRole: requestType === 'דחוף' ? 'חופל' : 'מפקד_ישיר',
        type: requestType === 'דחוף' ? 'URGENT_ALERT' : 'APPROVAL_NEEDED',
        message: `בקשת מפגש חופ"ל (${requestType}) מחייל ${soldierId}. אילוצים: ${constraints}. לאישור אוטומטי השב: אשר ${reqId}`,
      });

      writeLocalStore(store);
      return { reqId } as T;
    }

    case 'approveRequest': {
      const reqId = String(payload.reqId || '').trim();
      const requestedSlotId = payload.slotId ? String(payload.slotId) : '';
      const req = store.requests.find((r) => r.מזהה_בקשה === reqId);
      if (!req) throw new Error('הבקשה לא נמצאה');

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

      writeLocalStore(store);
      return {
        slotDate: slot.date,
        slotTime: `${slot.startTime}–${slot.endTime}`,
        slotId: slot.id,
      } as T;
    }

    case 'rejectRequest': {
      const reqId = String(payload.reqId || '').trim();
      const req = store.requests.find((r) => r.מזהה_בקשה === reqId);
      if (!req) throw new Error('הבקשה לא נמצאה');
      req.סטטוס_אישור_מפקד = 'נדחה';
      writeLocalStore(store);
      return { ok: true } as T;
    }

    case 'addAvailabilitySlot': {
      const date = String(payload.date || '').trim();
      const startTime = String(payload.startTime || '').trim();
      const endTime = String(payload.endTime || '').trim();
      if (!date || !startTime || !endTime) {
        throw new Error('יש למלא תאריך, שעת התחלה ושעת סיום');
      }
      if (endTime <= startTime) {
        throw new Error('שעת הסיום חייבת להיות מאוחרת משעת ההתחלה');
      }
      const nextNum = store.slots.length + 1;
      const newSlot: AvailabilitySlot = {
        id: `SLT-${String(nextNum).padStart(2, '0')}`,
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
      const slotId = String(payload.slotId || '').trim();
      const idx = store.slots.findIndex((s) => s.id === slotId && s.status === 'פנוי');
      if (idx === -1) throw new Error('ניתן למחוק רק סלוטים פנויים');
      store.slots.splice(idx, 1);
      writeLocalStore(store);
      return { deleted: slotId } as T;
    }

    case 'updateFollowUp': {
      const soldierId = String(payload.soldierId || '').trim().toUpperCase();
      const status = (payload.status as TreatmentStatus) || 'סגור';
      const fixedAppointment = String(payload.fixedAppointment || '').trim();
      const urgency = (payload.urgency as UrgencyLevel) || 'רגילה';
      const adminNote = String(payload.adminNote || '').trim();

      const { deadline14Days, deadline48Hours } = computeDeadlines(status, fixedAppointment);
      const isoAppt = fixedAppointment ? new Date(fixedAppointment).toISOString() : '';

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
      } else if (deadline14Days) {
        store.webhookLog.unshift({
          id: `WH-${Date.now().toString().slice(-4)}`,
          timestamp: new Date().toISOString(),
          targetId: commanderIdForSoldier(soldierId),
          targetRole: 'חופל',
          type: 'REMINDER_14D',
          message: `נפתחה הפניה לחייל ${soldierId} ללא מועד קבוע. יעד גג לביצוע (14 יום): ${formatHebrewDateTime(deadline14Days)}.`,
        });
      }

      writeLocalStore(store);
      return nextRecord as T;
    }

    case 'exportMilitary': {
      const format = ((payload.format as ExportFormat) || 'COPY').toUpperCase() as ExportFormat;
      const viewerId = String(payload.userId || '').trim();
      const managed = findManagedUser(store, viewerId);
      const viewerRole = managed?.role || 'חופל';
      const viewerScope = managed?.unitCode;

      const visibleTracking = viewerId
        ? store.tracking.filter((t) =>
            isWithinCommanderScope(viewerId, t.מזהה_חייל, viewerRole, viewerScope)
          )
        : store.tracking;

      const headers = [
        'מזהה_חייל',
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
        return [
          t.מזהה_חייל,
          u.battalion ? `G${u.battalion}` : '',
          u.company ? `P${u.company}` : '',
          u.platoon ? `M${u.platoon}` : '',
          t.סטטוס_טיפול,
          t.מועד_תור_קבוע ? formatHebrewDateTime(t.מועד_תור_קבוע) : '',
          t.דרגת_דחיפות,
          t.יעד_גג_14_יום ? formatHebrewDateTime(t.יעד_גג_14_יום) : '',
          t.יעד_החזרת_ממצאים_48_שעות ? formatHebrewDateTime(t.יעד_החזרת_ממצאים_48_שעות) : '',
          (t.הערה_מנהלתית || '').replace(/[\t\n\r,]/g, ' '),
        ];
      });

      if (format === 'CSV') {
        const csvLines = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c}"`).join(','))];
        return csvLines.join('\n') as T;
      }
      if (format === 'TSV') {
        const tsvLines = [headers.join('\t'), ...rows.map((r) => r.join('\t'))];
        return tsvLines.join('\n') as T;
      }

      const summaryLines = [
        `דוח סוף יום חופ"ל (בלמ"ס — טופס 102) | ${new Date().toLocaleDateString('he-IL')}`,
        `מסגרת: ${viewerScope === 'ALL' || !viewerScope ? 'כלל היחידה' : viewerScope}`,
        `סה"כ רשומות מעקב פעילות: ${visibleTracking.filter((t) => t.סטטוס_טיפול !== 'סגור').length}`,
        '----------------------------------------',
        ...rows.map(
          (r) =>
            `${r[0]} (${[r[1], r[2], r[3]].filter(Boolean).join('')}) | ${r[4]} | דחיפות: ${r[6]}${r[5] ? ` | תור קבוע: ${r[5]}` : ''}${r[7] ? ` | יעד 14 יום: ${r[7]}` : ''}${r[8] ? ` | ממצאים 48 ש׳: ${r[8]}` : ''}${r[9] ? ` | הערה: ${r[9]}` : ''}`
        ),
      ];
      return summaryLines.join('\n') as T;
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

  const response = await fetch(config.scriptUrl.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
  });

  if (!response.ok) {
    throw new Error(`שגיאת שרת (${response.status})`);
  }

  const json = (await response.json()) as { ok: boolean; data?: T; error?: string };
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
      ? data.users.map((incoming) => {
          if (incoming.pin === '[REDACTED]') {
            const existing = findManagedUser(current, incoming.userId);
            return existing ? { ...incoming, pin: existing.pin } : { ...incoming, pin: '1111' };
          }
          return incoming;
        })
      : current.users;

  // Ensure Chief Hopelet always remains intact and protected
  const hasAdmin = mergedUsers.some((u) => u.role === 'אדמין');
  if (!hasAdmin) {
    const existingAdmin = current.users.find((u) => u.isProtected);
    if (existingAdmin) mergedUsers.unshift(existingAdmin);
  }

  writeLocalStore({
    users: mergedUsers,
    requests: Array.isArray(data.requests) ? data.requests : current.requests,
    tracking: Array.isArray(data.tracking) ? data.tracking : current.tracking,
    slots: Array.isArray(data.slots) ? data.slots : current.slots,
    webhookLog: Array.isArray(data.webhookLog) ? data.webhookLog : current.webhookLog,
  });
}
