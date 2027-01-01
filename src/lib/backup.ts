import {
  AvailabilitySlot,
  BackendConfig,
  BackupHistoryEntry,
  BackupSettings,
  BackupSnapshot,
  ManagedUser,
  RequestRecord,
  TrackingRecord,
  WebhookEvent,
} from '../types';
import { downloadTextFile, formatHebrewDateTime } from './dateUtils';
import { matchesUnitScopeCode, parseUnitId } from './unitUtils';
import { isAllowedScriptUrl, isSafeEmail, sanitizeCsvCell } from './security';

const BACKUP_SETTINGS_KEY = 'hofel_backup_settings_v1';
const BACKUP_HISTORY_KEY = 'hofel_backup_history_v1';
const MAX_HISTORY_ITEMS = 14;

export const DEFAULT_BACKUP_SETTINGS: BackupSettings = {
  autoDailyEnabled: true,
  backupHour: 22,
  adminEmail: '',
  enableFileDuplicate: true,
  enableFirebaseBackup: true,
  includePinsInBackup: false,
  lastRunDate: '',
  lastRunAt: '',
};

export function loadBackupSettings(): BackupSettings {
  try {
    const raw = localStorage.getItem(BACKUP_SETTINGS_KEY);
    if (!raw) return DEFAULT_BACKUP_SETTINGS;
    return { ...DEFAULT_BACKUP_SETTINGS, ...(JSON.parse(raw) as Partial<BackupSettings>) };
  } catch {
    return DEFAULT_BACKUP_SETTINGS;
  }
}

export function saveBackupSettings(settings: BackupSettings): void {
  localStorage.setItem(BACKUP_SETTINGS_KEY, JSON.stringify(settings));
}

export function loadBackupHistory(): BackupHistoryEntry[] {
  try {
    const raw = localStorage.getItem(BACKUP_HISTORY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as BackupHistoryEntry[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveBackupHistory(entries: BackupHistoryEntry[]): void {
  localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS)));
}

export function getTodayKey(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDailyBackupDue(settings: BackupSettings): boolean {
  if (!settings.autoDailyEnabled) return false;
  const today = getTodayKey();
  if (settings.lastRunDate === today) return false;
  return new Date().getHours() >= settings.backupHour;
}

async function sha256Hex(content: string): Promise<string> {
  try {
    const bytes = new TextEncoder().encode(content);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    // Fallback deterministic hash for environments without subtle crypto
    let h = 2166136261;
    for (let i = 0; i < content.length; i++) {
      h ^= content.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `fnv-${(h >>> 0).toString(16).padStart(8, '0')}`;
  }
}

export async function createBackupSnapshot(payload: {
  createdBy: string;
  trigger: 'auto_daily' | 'manual';
  includePins: boolean;
  users: ManagedUser[];
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots: AvailabilitySlot[];
  webhookLog: WebhookEvent[];
}): Promise<BackupSnapshot> {
  const safeUsers = payload.includePins
    ? payload.users
    : payload.users.map((u) => ({ ...u, pin: '[REDACTED]' }));

  const data = {
    users: safeUsers,
    requests: payload.requests,
    tracking: payload.tracking,
    slots: payload.slots,
    webhookLog: payload.webhookLog,
  };

  const checksumSha256 = await sha256Hex(JSON.stringify(data));

  return {
    version: '1.0',
    createdAt: new Date().toISOString(),
    createdBy: payload.createdBy,
    trigger: payload.trigger,
    checksumSha256,
    includesPins: payload.includePins,
    counts: {
      users: safeUsers.length,
      requests: payload.requests.length,
      tracking: payload.tracking.length,
      slots: payload.slots.length,
      webhookLog: payload.webhookLog.length,
    },
    data,
  };
}

export function snapshotToCsv(snapshot: BackupSnapshot): string {
  const headers = [
    'סוג_רשומה',
    'מזהה',
    'גדוד',
    'פלוגה',
    'מחלקה',
    'סטטוס_או_סוג',
    'תאריך_או_מועד',
    'פירוט_מנהלתי',
  ];

  const rows: string[][] = [];

  snapshot.data.requests.forEach((r) => {
    const u = parseUnitId(r.מזהה_חייל);
    rows.push([
      'בקשה',
      `${r.מזהה_בקשה} / ${r.מזהה_חייל}`,
      u.battalion ? `G${u.battalion}` : '',
      u.company ? `P${u.company}` : '',
      u.platoon ? `M${u.platoon}` : '',
      `${r.סוג_בקשה} · ${r.סטטוס_אישור_מפקד}`,
      formatHebrewDateTime(r.תאריך_בקשה),
      (r.אילוצי_זמינות || '').replace(/[\r\n,]/g, ' '),
    ]);
  });

  snapshot.data.tracking.forEach((t) => {
    const u = parseUnitId(t.מזהה_חייל);
    rows.push([
      'מעקב',
      t.מזהה_חייל,
      u.battalion ? `G${u.battalion}` : '',
      u.company ? `P${u.company}` : '',
      u.platoon ? `M${u.platoon}` : '',
      `${t.סטטוס_טיפול} · ${t.דרגת_דחיפות}`,
      t.מועד_תור_קבוע
        ? formatHebrewDateTime(t.מועד_תור_קבוע)
        : t.יעד_גג_14_יום
        ? `יעד 14 יום: ${formatHebrewDateTime(t.יעד_גג_14_יום)}`
        : '',
      (t.הערה_מנהלתית || '').replace(/[\r\n,]/g, ' '),
    ]);
  });

  snapshot.data.users.forEach((usr) => {
    rows.push([
      'משתמש',
      usr.initials ? `${usr.userId} (${usr.initials})` : usr.userId,
      '',
      '',
      '',
      `${usr.role} · ${usr.active ? 'פעיל' : 'מושבת'}`,
      usr.unitCode,
      usr.label.replace(/[\r\n,]/g, ' '),
    ]);
  });

  return [
    headers.join(','),
    ...rows.map((r) => r.map((c) => `"${sanitizeCsvCell(c)}"`).join(',')),
  ].join('\n');
}

export async function createUnitArchiveSnapshot(payload: {
  unitCode: string;
  createdBy: string;
  users: ManagedUser[];
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots: AvailabilitySlot[];
}): Promise<BackupSnapshot> {
  const cleanUnit = payload.unitCode.trim().toUpperCase();
  if (!cleanUnit || cleanUnit === 'ALL') {
    throw new Error('לא ניתן להפיק ארכיון למסגרת כללית (ALL). יש לבחור מסגרת ספציפית.');
  }

  const scopedUsers = payload.users
    .filter((u) => {
      if (u.isProtected || u.role === 'אדמין') return false;
      return (
        matchesUnitScopeCode(u.unitCode, cleanUnit) ||
        matchesUnitScopeCode(u.userId, cleanUnit)
      );
    })
    .map((u) => ({ ...u, pin: '[REDACTED]' }));

  const scopedRequests = payload.requests.filter((r) =>
    matchesUnitScopeCode(r.מזהה_חייל, cleanUnit)
  );
  const scopedTracking = payload.tracking.filter((t) =>
    matchesUnitScopeCode(t.מזהה_חייל, cleanUnit)
  );
  const scopedSlots = payload.slots.filter(
    (s) => s.status === 'משובץ' && matchesUnitScopeCode(s.assignedSoldierId, cleanUnit)
  );

  const data = {
    users: scopedUsers,
    requests: scopedRequests,
    tracking: scopedTracking,
    slots: scopedSlots,
    webhookLog: [],
  };

  const checksumSha256 = await sha256Hex(JSON.stringify(data));

  return {
    version: `unit-archive-1.0:${cleanUnit}`,
    createdAt: new Date().toISOString(),
    createdBy: payload.createdBy,
    trigger: 'manual',
    checksumSha256,
    includesPins: false,
    counts: {
      users: scopedUsers.length,
      requests: scopedRequests.length,
      tracking: scopedTracking.length,
      slots: scopedSlots.length,
      webhookLog: 0,
    },
    data,
  };
}

export function unitArchiveToCsv(snapshot: BackupSnapshot, unitCode: string): string {
  const initialsById = new Map<string, string>();
  snapshot.data.users.forEach((u) => {
    if (u.initials) initialsById.set(u.userId.toUpperCase(), u.initials);
  });

  const headers = [
    'מסגרת_ארכיון',
    'סוג_רשומה',
    'מזהה',
    'ראשי_תיבות',
    'תאריך_או_מועד',
    'סטטוס_או_סוג',
    'סלוט_משובץ',
    'פירוט_מנהלתי',
  ];

  const rows: string[][] = [];

  snapshot.data.requests.forEach((r) => {
    rows.push([
      unitCode,
      'בקשה',
      `${r.מזהה_בקשה} / ${r.מזהה_חייל}`,
      initialsById.get(r.מזהה_חייל.toUpperCase()) || '',
      formatHebrewDateTime(r.תאריך_בקשה),
      `${r.סוג_בקשה} · ${r.סטטוס_אישור_מפקד}`,
      r.מזהה_סלוט_משובץ || '',
      (r.אילוצי_זמינות || '').replace(/[\r\n,]/g, ' '),
    ]);
  });

  snapshot.data.tracking.forEach((t) => {
    rows.push([
      unitCode,
      'מעקב',
      t.מזהה_חייל,
      initialsById.get(t.מזהה_חייל.toUpperCase()) || '',
      t.מועד_תור_קבוע
        ? formatHebrewDateTime(t.מועד_תור_קבוע)
        : t.יעד_גג_14_יום
        ? `יעד 14 יום: ${formatHebrewDateTime(t.יעד_גג_14_יום)}`
        : '',
      `${t.סטטוס_טיפול} · ${t.דרגת_דחיפות}`,
      '',
      (t.הערה_מנהלתית || '').replace(/[\r\n,]/g, ' '),
    ]);
  });

  snapshot.data.slots.forEach((s) => {
    const sid = s.assignedSoldierId || '';
    rows.push([
      unitCode,
      'שיבוץ_סלוט',
      sid || s.id,
      initialsById.get(sid.toUpperCase()) || '',
      `${s.date} ${s.startTime}-${s.endTime}`,
      s.status,
      s.id,
      s.assignedReqId || '',
    ]);
  });

  snapshot.data.users.forEach((usr) => {
    rows.push([
      unitCode,
      'משתמש',
      usr.userId,
      usr.initials || '',
      usr.unitCode,
      `${usr.role} · ${usr.active ? 'פעיל' : 'מושבת'}`,
      '',
      usr.label.replace(/[\r\n,]/g, ' '),
    ]);
  });

  return (
    '\uFEFF' +
    [
      headers.map((h) => `"${sanitizeCsvCell(h)}"`).join(','),
      ...rows.map((r) => r.map((c) => `"${sanitizeCsvCell(c)}"`).join(',')),
    ].join('\n')
  );
}

export function downloadUnitArchive(snapshot: BackupSnapshot, unitCode: string): {
  jsonName: string;
  csvName: string;
} {
  const safeUnit = unitCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const dateTag = snapshot.createdAt.slice(0, 10);
  const baseName = `archive_unit_${safeUnit}_${dateTag}`;
  const jsonName = `${baseName}.json`;
  const csvName = `${baseName}.csv`;

  downloadTextFile(jsonName, JSON.stringify(snapshot, null, 2), 'application/json;charset=utf-8');
  window.setTimeout(() => {
    downloadTextFile(csvName, unitArchiveToCsv(snapshot, safeUnit), 'text/csv;charset=utf-8');
  }, 250);

  return { jsonName, csvName };
}

export function downloadBackupDuplicates(snapshot: BackupSnapshot): void {
  const dateTag = snapshot.createdAt.slice(0, 10);
  const timeTag = snapshot.createdAt.slice(11, 16).replace(':', '');
  const baseName = `hofel_backup_${dateTag}_${timeTag}`;

  downloadTextFile(`${baseName}.json`, JSON.stringify(snapshot, null, 2));
  // Slight stagger prevents browser blocking simultaneous dual downloads
  window.setTimeout(() => {
    downloadTextFile(`${baseName}_duplicate.csv`, snapshotToCsv(snapshot));
  }, 250);
}

export function buildMailtoBackupUrl(email: string, snapshot: BackupSnapshot): string {
  const dateHe = new Date(snapshot.createdAt).toLocaleDateString('he-IL');
  const subject = encodeURIComponent(`גיבוי יומי מערכת חופ"ל ופיקוד (בלמ"ס) — ${dateHe}`);
  const body = encodeURIComponent(
    [
      `דוח גיבוי יומי (בלמ"ס — טופס 102 בלבד)`,
      `תאריך: ${formatHebrewDateTime(snapshot.createdAt)}`,
      `הופק על ידי: ${snapshot.createdBy}`,
      `חתימת תקינות (SHA-256): ${snapshot.checksumSha256}`,
      `--------------------------------`,
      `בקשות: ${snapshot.counts.requests}`,
      `מעקבים והפניות: ${snapshot.counts.tracking}`,
      `סלוטים: ${snapshot.counts.slots}`,
      `משתמשים: ${snapshot.counts.users}`,
      `אירועי Webhook: ${snapshot.counts.webhookLog}`,
      ``,
      `הערה: קבצי הגיבוי המלאים (.json + .csv) הורדו למחשב. לשליחה אוטומטית עם קבצים מצורפים יש לחבר SCRIPT_URL (Code.gs).`,
    ].join('\n')
  );
  return `mailto:${encodeURIComponent(email.trim())}?subject=${subject}&body=${body}`;
}

export async function runAndPersistBackup(params: {
  snapshot: BackupSnapshot;
  settings: BackupSettings;
  backendConfig: BackendConfig;
  adminId: string;
  adminPin: string;
  downloadFiles: boolean;
}): Promise<{ entry: BackupHistoryEntry; updatedSettings: BackupSettings }> {
  const { snapshot, settings, backendConfig, adminId, adminPin, downloadFiles } = params;

  let fileStatus: BackupHistoryEntry['destinations']['fileDuplicate'] = 'skipped';
  if (downloadFiles && settings.enableFileDuplicate) {
    downloadBackupDuplicates(snapshot);
    fileStatus = 'downloaded';
  }

  let emailStatus: BackupHistoryEntry['destinations']['email'] = 'skipped';
  let emailError: string | undefined;

  if (settings.adminEmail.trim()) {
    if (!isSafeEmail(settings.adminEmail)) {
      emailStatus = 'error';
      emailError = 'כתובת הדוא״ל אינה תקינה.';
    } else if (backendConfig.mode === 'live' && backendConfig.scriptUrl.trim()) {
      try {
        if (!isAllowedScriptUrl(backendConfig.scriptUrl)) {
          throw new Error('כתובת השרת אינה מאושרת (נדרשת כתובת Google Apps Script).');
        }
        const res = await fetch(backendConfig.scriptUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'sendBackupEmail',
            adminId,
            adminPin,
            targetEmail: settings.adminEmail.trim(),
            subject: `גיבוי יומי מערכת חופ"ל (בלמ"ס) — ${snapshot.createdAt.slice(0, 10)}`,
            backupJson: JSON.stringify(snapshot),
            backupCsv: snapshotToCsv(snapshot),
          }),
        });
        const json = (await res.json()) as { ok: boolean; error?: string };
        if (!json.ok) {
          throw new Error(json.error || 'כשל בשליחת מייל גיבוי');
        }
        emailStatus = 'sent';
      } catch (err) {
        emailStatus = 'error';
        emailError = err instanceof Error ? err.message : 'שגיאה בשליחת מייל דרך SCRIPT_URL';
      }
    } else {
      emailStatus = 'queued_local';
    }
  }

  const entry: BackupHistoryEntry = {
    id: `BKP-${Date.now().toString().slice(-6)}`,
    createdAt: snapshot.createdAt,
    dateKey: getTodayKey(),
    trigger: snapshot.trigger,
    checksumSha256: snapshot.checksumSha256,
    counts: snapshot.counts,
    destinations: {
      localStore: 'ok',
      fileDuplicate: fileStatus,
      firebase: settings.enableFirebaseBackup ? 'pending_setup' : 'skipped',
      email: emailStatus,
    },
    emailTarget: settings.adminEmail.trim() || undefined,
    emailError,
    snapshot,
  };

  const history = loadBackupHistory();
  saveBackupHistory([entry, ...history]);

  const updatedSettings: BackupSettings = {
    ...settings,
    lastRunDate: getTodayKey(),
    lastRunAt: snapshot.createdAt,
  };
  saveBackupSettings(updatedSettings);

  return { entry, updatedSettings };
}

export function isValidEmail(email: string): boolean {
  return isSafeEmail(email);
}
