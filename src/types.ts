export type UserRole =
  | 'חייל'
  | 'מפקד_ישיר'
  | 'ממ'
  | 'מפ'
  | 'חופל'
  | 'אחראי_תורנויות'
  | 'אדמין';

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
  initials?: string;
  initialsMap?: Record<string, string>;
}

export interface AuthSession {
  userId: string;
  pin: string;
  role: UserRole;
  unitCode?: string;
  initials?: string;
  data: DashboardData;
  mode: BackendMode;
  isDemo?: boolean;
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

export type DemoRoleOptionId =
  | 'soldier'
  | 'squad'
  | 'platoon'
  | 'company'
  | 'medic'
  | 'duty'
  | 'admin';

export interface DemoAccount {
  userId: string;
  pin: string;
  role: UserRole;
  unitCode: string;
  label: string;
  scopeNote: string;
  initials?: string;
}

export interface ManagedUser {
  userId: string;
  pin: string;
  role: UserRole;
  unitCode: string; // "ALL", "1", "12", "121", etc.
  label: string;
  active: boolean;
  initials?: string;
  isProtected?: boolean;
  updatedAt?: string;
}

export type UnitSoldierResetAction = 'delete' | 'disable' | 'reset_pins';

export interface UnitResetResult {
  unitCode: string;
  deletedRequests: number;
  deletedTracking: number;
  releasedSlots: number;
  affectedUsers: number;
  protectedSkipped: number;
  soldierAction: UnitSoldierResetAction;
}

export interface BackupSettings {
  autoDailyEnabled: boolean;
  backupHour: number; // 0-23
  adminEmail: string;
  enableFileDuplicate: boolean; // JSON + CSV duplicate downloads
  enableFirebaseBackup: boolean;
  includePinsInBackup: boolean;
  lastRunDate: string; // YYYY-MM-DD
  lastRunAt: string; // ISO
}

export interface BackupSnapshot {
  version: string;
  createdAt: string;
  createdBy: string;
  trigger: 'auto_daily' | 'manual';
  checksumSha256: string;
  includesPins: boolean;
  counts: {
    users: number;
    requests: number;
    tracking: number;
    slots: number;
    webhookLog: number;
  };
  data: {
    users: ManagedUser[];
    requests: RequestRecord[];
    tracking: TrackingRecord[];
    slots: AvailabilitySlot[];
    webhookLog: WebhookEvent[];
  };
}

export interface BackupHistoryEntry {
  id: string;
  createdAt: string;
  dateKey: string;
  trigger: 'auto_daily' | 'manual';
  checksumSha256: string;
  counts: BackupSnapshot['counts'];
  destinations: {
    localStore: 'ok';
    fileDuplicate: 'downloaded' | 'skipped';
    firebase: 'pending_setup' | 'skipped';
    email: 'sent' | 'queued_local' | 'skipped' | 'error';
  };
  emailTarget?: string;
  emailError?: string;
  snapshot: BackupSnapshot;
}
