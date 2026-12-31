import {
  ApprovalStatus,
  AvailabilitySlot,
  BackendConfig,
  BlockedDutyRecord,
  DashboardData,
  DemoAccount,
  ExportFormat,
  InputChannel,
  RequestRecord,
  RequestType,
  TrackingRecord,
  TreatmentStatus,
  UrgencyLevel,
  UserRole,
  WebhookEvent,
} from '../types';
import { computeDeadlines, formatHebrewDateTime } from './dateUtils';

const CONFIG_KEY = 'hofel_backend_config_v1';
const STORE_KEY = 'hofel_local_store_v1';

declare global {
  interface Window {
    HOFEL_CONFIG?: {
      scriptUrl?: string;
    };
  }
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    userId: 'P1-04',
    pin: '1111',
    role: 'חייל',
    label: 'חייל (מחלקה 1)',
    scopeNote: 'הגשת בקשות וצפייה במצב אישי בלבד',
  },
  {
    userId: 'CMD-P1',
    pin: '2222',
    role: 'מפקד_ישיר',
    label: 'מפקד ישיר (מחלקה 1)',
    scopeNote: 'רואה ואושר בקשות של P1-04, P1-07, P1-09 בלבד',
  },
  {
    userId: 'MM-01',
    pin: '3333',
    role: 'ממ',
    label: 'מ"מ (מחלקות 1–2)',
    scopeNote: 'צפייה ואישור לכל חיילי מחלקות 1–2',
  },
  {
    userId: 'MP-01',
    pin: '4444',
    role: 'מפ',
    label: 'מ"פ (פלוגה)',
    scopeNote: 'צפייה ואישור ברמה הפלוגתית',
  },
  {
    userId: 'MEDIC-01',
    pin: '5555',
    role: 'חופל',
    label: 'חופ"ל',
    scopeNote: 'ניהול סלוטים, מעקב הפניות, שיבוץ ידני וייצוא',
  },
  {
    userId: 'DUTY-01',
    pin: '6666',
    role: 'אחראי_תורנויות',
    label: 'אחראי תורנויות',
    scopeNote: 'תצוגה מצומצמת של תאריכים חסומים בלבד',
  },
];

interface LocalStore {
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

function createInitialStore(): LocalStore {
  return {
    requests: [
      {
        מזהה_בקשה: 'REQ-104201',
        מזהה_חייל: 'P1-04',
        תאריך_בקשה: isoOffsetDays(0, 8, 15),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'פנוי אחרי השעה 13:00',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104198',
        מזהה_חייל: 'P1-07',
        תאריך_בקשה: isoOffsetDays(0, 7, 40),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'דחוף',
        אילוצי_זמינות: 'זמין מיידית (ללא שמירה עד 12:00)',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104182',
        מזהה_חייל: 'P1-09',
        תאריך_בקשה: isoOffsetDays(-1, 16, 20),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'זמין בשעות הבוקר',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-01 (${dateYMD(0)} 09:30)`,
      },
      {
        מזהה_בקשה: 'REQ-104190',
        מזהה_חייל: 'P2-03',
        תאריך_בקשה: isoOffsetDays(0, 9, 5),
        ערוץ_קלט: 'WhatsApp',
        סוג_בקשה: 'שגרה',
        אילוצי_זמינות: 'לא בזמן אימון בוקר',
        סטטוס_אישור_מפקד: 'ממתין',
        מזהה_סלוט_משובץ: '',
      },
      {
        מזהה_בקשה: 'REQ-104175',
        מזהה_חייל: 'P3-11',
        תאריך_בקשה: isoOffsetDays(-2, 11, 10),
        ערוץ_קלט: 'WebForm',
        סוג_בקשה: 'מעקב',
        אילוצי_זמינות: 'פנוי יום ג׳',
        סטטוס_אישור_מפקד: 'אושר',
        מזהה_סלוט_משובץ: `SLT-02 (${dateYMD(1)} 10:00)`,
      },
    ],
    tracking: [
      {
        מזהה_חייל: 'P1-04',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(3, 11, 30),
        דרגת_דחיפות: 'בינונית',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(5, 11, 30),
        הערה_מנהלתית: 'נדרשת הסעה הלוך-חזור (מועד קבוע)',
        עודכן_לאחרונה: isoOffsetDays(-1, 14, 0),
      },
      {
        מזהה_חייל: 'P1-09',
        סטטוס_טיפול: 'מעקב_חופל',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'רגילה',
        יעד_גג_14_יום: isoOffsetDays(1, 18, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'מעקב מנהלתי והערכת המשך (ימי ב׳)',
        עודכן_לאחרונה: isoOffsetDays(-12, 10, 0),
      },
      {
        מזהה_חייל: 'P2-03',
        סטטוס_טיפול: 'רופא_יחידה',
        מועד_תור_קבוע: '',
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: isoOffsetDays(6, 17, 0),
        יעד_החזרת_ממצאים_48_שעות: '',
        הערה_מנהלתית: 'ממתין לשיבוץ רופא יחידה — ללא חריגת 14 יום',
        עודכן_לאחרונה: isoOffsetDays(-8, 12, 0),
      },
      {
        מזהה_חייל: 'P3-11',
        סטטוס_טיפול: 'הפניה_חיצונית',
        מועד_תור_קבוע: isoOffsetDays(1, 8, 45),
        דרגת_דחיפות: 'דחופה',
        יעד_גג_14_יום: '',
        יעד_החזרת_ממצאים_48_שעות: isoOffsetDays(3, 8, 45),
        הערה_מנהלתית: 'מועד חיצוני נעול — אין לשבץ לתורנות באותו בוקר',
        עודכן_לאחרונה: isoOffsetDays(-2, 15, 30),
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
        assignedSoldierId: 'P1-09',
      },
      {
        id: 'SLT-02',
        date: dateYMD(1),
        startTime: '10:00',
        endTime: '10:30',
        status: 'משובץ',
        assignedReqId: 'REQ-104175',
        assignedSoldierId: 'P3-11',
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
        targetId: 'CMD-P1',
        targetRole: 'מפקד_ישיר',
        type: 'APPROVAL_NEEDED',
        message:
          'בקשת מפגש חופ"ל (שגרה) מחייל P1-04. אילוצים: פנוי אחרי השעה 13:00. לאישור אוטומטי השב: אשר REQ-104201',
      },
      {
        id: 'WH-002',
        timestamp: isoOffsetDays(0, 7, 41),
        targetRole: 'חופל',
        type: 'URGENT_ALERT',
        message:
          'התראה דחופה: בקשת מפגש חופ"ל מחייל P1-07 (REQ-104198). ממתין לאישור מפקד ישיר CMD-P1.',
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
    return JSON.parse(raw) as LocalStore;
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

function commanderForSoldier(soldierId: string): string {
  const upper = soldierId.toUpperCase();
  if (upper.startsWith('P1')) return 'CMD-P1';
  if (upper.startsWith('P2')) return 'MM-01';
  return 'MP-01';
}

function canSeeSoldier(role: UserRole, viewerId: string, soldierId: string): boolean {
  const sid = soldierId.toUpperCase();
  const vid = viewerId.toUpperCase();
  if (role === 'חופל' || role === 'מפ') return true;
  if (role === 'ממ') return sid.startsWith('P1') || sid.startsWith('P2') || sid === vid;
  if (role === 'מפקד_ישיר') return sid.startsWith('P1') || sid === vid;
  return sid === vid;
}

function buildBlockedDuties(store: LocalStore): BlockedDutyRecord[] {
  const rows: BlockedDutyRecord[] = [];
  store.tracking.forEach((t) => {
    if (t.מועד_תור_קבוע && t.סטטוס_טיפול !== 'סגור') {
      rows.push({
        מזהה_חייל: t.מזהה_חייל,
        מועד_תור_קבוע: t.מועד_תור_קבוע,
        סטטוס_תורנויות: 'חסום לתורנות',
      });
    }
  });
  store.slots.forEach((s) => {
    if (s.status === 'משובץ' && s.assignedSoldierId) {
      rows.push({
        מזהה_חייל: s.assignedSoldierId,
        מועד_תור_קבוע: `${s.date}T${s.startTime}:00`,
        סטטוס_תורנויות: 'חסום (מפגש חופ"ל)',
      });
    }
  });
  return rows.sort((a, b) => a.מועד_תור_קבוע.localeCompare(b.מועד_תור_קבוע));
}

function resolveAccount(userId: string, pin: string): DemoAccount | null {
  const id = userId.trim().toUpperCase();
  const exact = DEMO_ACCOUNTS.find(
    (a) => a.userId.toUpperCase() === id && a.pin === pin.trim()
  );
  if (exact) return exact;

  // Allow any P1/P2/P3 soldier ID in local mode with PIN 1111 for easy testing
  if (/^P[1-9]-\d{2}$/.test(id) && pin.trim() === '1111') {
    return {
      userId: id,
      pin: '1111',
      role: 'חייל',
      label: `חייל (${id})`,
      scopeNote: 'גישה אישית',
    };
  }
  return null;
}

function localDispatch<T>(action: string, payload: Record<string, unknown>): T {
  const store = readLocalStore();

  switch (action) {
    case 'loginAndFetch': {
      const userId = String(payload.userId || '').trim().toUpperCase();
      const pin = String(payload.pin || '').trim();
      const account = resolveAccount(userId, pin);
      if (!account) {
        throw new Error('מזהה אנונימי או קוד גישה (PIN) שגויים');
      }

      if (account.role === 'אחראי_תורנויות') {
        const result: DashboardData = {
          role: account.role,
          requests: [],
          tracking: [],
          blockedDuties: buildBlockedDuties(store),
        };
        return result as T;
      }

      const requests = store.requests.filter((r) =>
        canSeeSoldier(account.role, account.userId, r.מזהה_חייל)
      );
      const tracking = store.tracking.filter((t) =>
        canSeeSoldier(account.role, account.userId, t.מזהה_חייל)
      );

      const result: DashboardData = {
        role: account.role,
        requests,
        tracking,
        blockedDuties: buildBlockedDuties(store),
        slots: account.role === 'חופל' || account.role === 'מפקד_ישיר' || account.role === 'ממ' || account.role === 'מפ'
          ? store.slots
          : undefined,
      };
      return result as T;
    }

    case 'submitRequest': {
      const soldierId = String(payload.soldierId || '').trim().toUpperCase();
      const channel = (payload.channel as InputChannel) || 'WebForm';
      const requestType = (payload.requestType as RequestType) || 'שגרה';
      const constraints = String(payload.constraints || '').trim() || 'ללא אילוצים';

      const num = Math.floor(104210 + Math.random() * 89000);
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

      const cmdId = commanderForSoldier(soldierId);
      store.webhookLog.unshift({
        id: `WH-${Date.now().toString().slice(-4)}`,
        timestamp: new Date().toISOString(),
        targetId: cmdId,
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
        message: `בקשה ${req.מזהה_בקשה} אושרה ושובצה לתאריך ${slot.date} בשעה ${slot.startTime}–${slot.endTime}. החלון נחסם לתורנויות.`,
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
          targetId: commanderForSoldier(soldierId),
          targetRole: 'אחראי_תורנויות',
          type: 'DUTY_BLOCKED',
          message: `חסימת תורנות: לחייל ${soldierId} נקבע מועד רפואי נעול בתאריך ${formatHebrewDateTime(isoAppt)}. אין לשנות מועד ללא אישור רפואי.`,
        });
      } else if (deadline14Days) {
        store.webhookLog.unshift({
          id: `WH-${Date.now().toString().slice(-4)}`,
          timestamp: new Date().toISOString(),
          targetId: commanderForSoldier(soldierId),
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
      const headers = [
        'מזהה_חייל',
        'סטטוס_טיפול',
        'מועד_תור_קבוע',
        'דחיפות',
        'יעד_14_יום',
        'ממצאים_48_שעות',
        'הערה_מנהלתית',
      ];
      const rows = store.tracking.map((t) => [
        t.מזהה_חייל,
        t.סטטוס_טיפול,
        t.מועד_תור_קבוע ? formatHebrewDateTime(t.מועד_תור_קבוע) : '',
        t.דרגת_דחיפות,
        t.יעד_גג_14_יום ? formatHebrewDateTime(t.יעד_גג_14_יום) : '',
        t.יעד_החזרת_ממצאים_48_שעות ? formatHebrewDateTime(t.יעד_החזרת_ממצאים_48_שעות) : '',
        (t.הערה_מנהלתית || '').replace(/[\t\n\r,]/g, ' '),
      ]);

      if (format === 'CSV') {
        const csvLines = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c}"`).join(','))];
        return csvLines.join('\n') as T;
      }
      if (format === 'TSV') {
        const tsvLines = [headers.join('\t'), ...rows.map((r) => r.join('\t'))];
        return tsvLines.join('\n') as T;
      }

      // COPY-ready human structured summary
      const summaryLines = [
        `דוח סוף יום חופ"ל (בלמ"ס — טופס 102) | ${new Date().toLocaleDateString('he-IL')}`,
        `סה"כ רשומות מעקב פעילות: ${store.tracking.filter((t) => t.סטטוס_טיפול !== 'סגור').length}`,
        `בקשות ממתינות לאישור מפקד: ${store.requests.filter((r) => r.סטטוס_אישור_מפקד === 'ממתין').length}`,
        '----------------------------------------',
        ...rows.map(
          (r) =>
            `${r[0]} | ${r[1]} | דחיפות: ${r[3]}${r[2] ? ` | תור קבוע: ${r[2]}` : ''}${r[4] ? ` | יעד 14 יום: ${r[4]}` : ''}${r[5] ? ` | ממצאים 48 ש׳: ${r[5]}` : ''}${r[6] ? ` | הערה: ${r[6]}` : ''}`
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
    // Brief natural delay so loading states remain crisp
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
