import { useRef, useState, FormEvent, ChangeEvent } from 'react';
import {
  AlertCircle,
  Download,
  Mail,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  AvailabilitySlot,
  BackendConfig,
  BackupHistoryEntry,
  BackupSettings,
  BackupSnapshot,
  ManagedUser,
  RequestRecord,
  TrackingRecord,
  UnitResetResult,
  UnitSoldierResetAction,
} from '../types';
import {
  buildMailtoBackupUrl,
  downloadBackupDuplicates,
  isValidEmail,
} from '../lib/backup';
import { formatHebrewDateTime } from '../lib/dateUtils';
import { logSecurityEvent, verifyBackupSnapshot } from '../lib/security';
import { InfoTrigger } from './HelpContext';
import { UnitResetSection } from './UnitResetSection';

interface BackupSectionProps {
  adminId: string;
  users: ManagedUser[];
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots: AvailabilitySlot[];
  settings: BackupSettings;
  history: BackupHistoryEntry[];
  backendConfig: BackendConfig;
  running: boolean;
  onSaveSettings: (next: BackupSettings) => void;
  onRunBackupNow: (downloadFiles: boolean) => Promise<void>;
  onRestoreSnapshot: (snapshot: BackupSnapshot) => Promise<void>;
  onResetUnitData: (payload: {
    unitCode: string;
    confirmUnitCode: string;
    soldierAction: UnitSoldierResetAction;
  }) => Promise<UnitResetResult>;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function BackupSection({
  adminId,
  users,
  requests,
  tracking,
  slots,
  settings,
  history,
  backendConfig,
  running,
  onSaveSettings,
  onRunBackupNow,
  onRestoreSnapshot,
  onResetUnitData,
}: BackupSectionProps) {
  const [draft, setDraft] = useState<BackupSettings>(settings);
  const [emailError, setEmailError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const latestEntry = history[0] || null;

  function handleSave(e: FormEvent) {
    e.preventDefault();
    setEmailError('');
    if (draft.adminEmail.trim() && !isValidEmail(draft.adminEmail)) {
      setEmailError('כתובת הדוא״ל אינה תקינה.');
      return;
    }
    onSaveSettings({ ...draft, adminEmail: draft.adminEmail.trim() });
  }

  async function handleFileRestore(e: ChangeEvent<HTMLInputElement>) {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('קובץ הגיבוי גדול מדי (מגבלה: 5MB).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const check = await verifyBackupSnapshot(parsed);
      if (!check.valid) {
        logSecurityEvent('BACKUP_TAMPER_BLOCKED', 'oriyayo007', check.reason, 'critical');
        throw new Error(check.reason);
      }
      await onRestoreSnapshot(check.snapshot);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'שגיאה בקריאת קובץ הגיבוי');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
              <ShieldCheck className="h-4 w-4 text-[#1B365D]" aria-hidden="true" />
              <span>גיבוי יומי אוטומטי, כפילות ושליחה לדוא״ל אדמין</span>
              <InfoTrigger topicId="admin-backup" label="הסבר על גיבוי יומי ושחזור" />
            </h2>
          </div>
          {settings.lastRunAt && (
            <span className="text-xs text-[#64748B] tabular-nums">
              גיבוי אחרון: {formatHebrewDateTime(settings.lastRunAt)}
            </span>
          )}
        </div>

        {/* Honest Firebase provisioning status banner */}
        <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
          <div className="leading-relaxed">
            <strong className="font-semibold">Firebase: </strong>
            החיבור לענן ממתין להקמה בשרת; בינתיים הגיבוי המקומי, ההורדות והדוא״ל פועלים.
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-5">
              <label htmlFor="adminBackupEmail" className="mb-1 block text-xs font-medium text-[#0F172A]">
                כתובת דוא״ל של האדמין לקבלת הגיבוי היומי
              </label>
              <input
                id="adminBackupEmail"
                dir="ltr"
                type="email"
                value={draft.adminEmail}
                onChange={(e) => setDraft({ ...draft, adminEmail: e.target.value })}
                placeholder="admin@unit.example"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-left font-mono text-sm text-[#0F172A] focus:border-[#1B365D]"
              />
              {emailError && (
                <p className="mt-1 text-xs text-[#B91C1C]">{emailError}</p>
              )}
            </div>

            <div className="md:col-span-3">
              <label htmlFor="backupHour" className="mb-1 block text-xs font-medium text-[#0F172A]">
                שעת גיבוי יומית
              </label>
              <select
                id="backupHour"
                value={draft.backupHour}
                onChange={(e) => setDraft({ ...draft, backupHour: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
              >
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end md:col-span-4">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-medium text-[#0F172A]">
                <input
                  type="checkbox"
                  checked={draft.autoDailyEnabled}
                  onChange={(e) => setDraft({ ...draft, autoDailyEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#1B365D]"
                />
                הפעל גיבוי יומי אוטומטי
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 border-y border-[#E2E8F0] py-3 text-xs text-[#334155]">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={draft.enableFileDuplicate}
                onChange={(e) => setDraft({ ...draft, enableFileDuplicate: e.target.checked })}
                className="h-4 w-4 accent-[#1B365D]"
              />
              כפילות קבצים אוטומטית (JSON מלא + CSV)
            </label>

            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={draft.enableFirebaseBackup}
                onChange={(e) => setDraft({ ...draft, enableFirebaseBackup: e.target.checked })}
                className="h-4 w-4 accent-[#1B365D]"
              />
              סנכרון Firebase Firestore
            </label>

            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={draft.includePinsInBackup}
                onChange={(e) => setDraft({ ...draft, includePinsInBackup: e.target.checked })}
                className="h-4 w-4 accent-[#1B365D]"
              />
              כלול קודי PIN בגיבוי
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A]"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                שמור הגדרות גיבוי
              </button>

              <button
                type="button"
                disabled={running}
                onClick={() => void onRunBackupNow(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {running ? 'מגבה...' : 'בצע גיבוי וכפילות עכשיו'}
              </button>

              {latestEntry && settings.adminEmail && isValidEmail(settings.adminEmail) && (
                <a
                  href={buildMailtoBackupUrl(settings.adminEmail, latestEntry.snapshot)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:border-[#1B365D]"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  שלח טיוטת מייל לאדמין
                </a>
              )}
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleFileRestore(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1B365D] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B365D] hover:bg-[#F8FAFC]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                שחזר מקובץ JSON
              </button>
            </div>
          </div>

          {uploadError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
              {uploadError}
            </p>
          )}

          <p className="text-[11px] text-[#64748B]">
            {backendConfig.mode === 'live'
              ? 'דוא״ל יומי נשלח ישירות דרך Apps Script.'
              : 'דוא״ל מקומי: השתמש ב״שלח טיוטת מייל לאדמין״ או חבר Apps Script לשליחה אוטומטית.'}
          </p>
        </form>
      </section>

      {/* Backup History */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h3 className="text-base font-semibold text-[#0F172A]">
            היסטוריית גיבויים יומיים (עד 14 עותקים אחרונים)
          </h3>
          <span className="text-xs text-[#64748B] tabular-nums">{history.length} גיבויים</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">תאריך ושעה</th>
                <th className="py-2.5 px-3 font-medium">הפעלה</th>
                <th className="py-2.5 px-3 font-medium">תכולה</th>
                <th className="py-2.5 px-3 font-medium">חתימת SHA-256</th>
                <th className="py-2.5 px-3 font-medium">יעדים</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">פעולות</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[#64748B]">
                    טרם בוצעו גיבויים. לחץ על ״בצע גיבוי וכפילות עכשיו״ ליצירת נקודת השחזור הראשונה.
                  </td>
                </tr>
              ) : (
                history.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pl-3 pr-2 font-mono text-xs text-[#0F172A] tabular-nums">
                      {formatHebrewDateTime(entry.createdAt)}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#334155]">
                      {entry.trigger === 'auto_daily' ? 'אוטומטי יומי' : 'ידני'}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#475569] tabular-nums">
                      {entry.counts.requests} בקשות · {entry.counts.tracking} מעקבים · {entry.counts.users} משתמשים
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[#64748B]">
                      {entry.checksumSha256.slice(0, 12)}…
                    </td>
                    <td className="py-3 px-3 text-xs text-[#334155]">
                      <span>קובץ: {entry.destinations.fileDuplicate === 'downloaded' ? 'הורד (כפול)' : 'שמור בהיסטוריה'}</span>
                      <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">·</span>
                      <span>
                        דוא״ל:{' '}
                        {entry.destinations.email === 'sent'
                          ? 'נשלח'
                          : entry.destinations.email === 'queued_local'
                          ? 'ממתין לשליחה מקומית'
                          : entry.destinations.email === 'error'
                          ? 'שגיאה'
                          : 'לא הוגדר'}
                      </span>
                      {entry.destinations.firebase === 'pending_setup' && (
                        <>
                          <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">·</span>
                          <span className="text-[#B45309]">Firebase: ממתין לחיבור</span>
                        </>
                      )}
                    </td>
                    <td className="py-3 pr-3 pl-2">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => downloadBackupDuplicates(entry.snapshot)}
                          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#1B365D] hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          כפילות
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRestoreSnapshot(entry.snapshot)}
                          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#475569] hover:text-[#1B365D] hover:underline"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          שחזר
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <UnitResetSection
        adminId={adminId}
        users={users}
        requests={requests}
        tracking={tracking}
        slots={slots}
        onResetUnitData={onResetUnitData}
      />
    </div>
  );
}
