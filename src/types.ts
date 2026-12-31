export type UserRole =
  | 'חייל'
  | 'מפקד_ישיר'
  | 'ממ'
  | 'מפ'
  | 'חופל'
  | 'אחראי_תורנויות';

export type RequestType = 'שגרה' | 'מעקב' | 'דחוף';
export type InputChannel = 'WebForm' | 'WhatsApp' | 'ידני';
export type ApprovalStatus = 'ממתין' | 'אושר' | 'נדחה';
export type TreatmentStatus = 'סגור' | 'מעקב_חופל' | 'רופא_יחידה' | 'הפניה_חיצונית';
export type UrgencyLevel = 'רגילה' | 'בינונית' | 'דחופה';
export type ExportFormat = 'COPY' | 'TSV' | 'CSV';
export type BackendMode = 'local' | 'live';

export interface RequestRecord {
  מזהה_בקשה: string;
  מזהה_חייל: string;
  תאריך_בקשה: string;
  ערוץ_קלט: InputChannel;
  סוג_בקשה: RequestType;
  אילוצי_זמינות: string;
  סטטוס_אישור_מפקד: ApprovalStatus;
  מזהה_סלוט_משובץ?: string;
}

export interface TrackingRecord {
  מזהה_חייל: string;
  סטטוס_טיפול: TreatmentStatus;
  מועד_תור_קבוע?: string;
  דרגת_דחיפות: UrgencyLevel;
  יעד_גג_14_יום?: string;
  יעד_החזרת_ממצאים_48_שעות?: string;
  הערה_מנהלתית?: string;
  עודכן_לאחרונה?: string;
}

export interface BlockedDutyRecord {
  מזהה_חייל: string;
  מועד_תור_קבוע: string;
  סטטוס_תורנויות: string;
}

export interface AvailabilitySlot {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: 'פנוי' | 'משובץ';
  assignedReqId?: string;
  assignedSoldierId?: string;
}

export interface DashboardData {
  role: UserRole;
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  blockedDuties: BlockedDutyRecord[];
  slots?: AvailabilitySlot[];
}

export interface AuthSession {
  userId: string;
  pin: string;
  role: UserRole;
  data: DashboardData;
  mode: BackendMode;
}

export interface WebhookEvent {
  id: string;
  timestamp: string;
  targetId?: string;
  targetRole?: string;
  type:
    | 'APPROVAL_NEEDED'
    | 'ASSIGNED'
    | 'DUTY_BLOCKED'
    | 'URGENT_ALERT'
    | 'REMINDER_14D'
    | 'REMINDER_48H';
  message: string;
}

export interface BackendConfig {
  mode: BackendMode;
  scriptUrl: string;
}

export interface DemoAccount {
  userId: string;
  pin: string;
  role: UserRole;
  label: string;
  scopeNote: string;
}
