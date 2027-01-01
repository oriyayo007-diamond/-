import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, CheckCircle2, RotateCcw, ShieldAlert } from 'lucide-react';
import {
  AvailabilitySlot,
  ManagedUser,
  RequestRecord,
  TrackingRecord,
  UnitResetResult,
  UnitSoldierResetAction,
} from '../types';
import { formatUnitLabel, matchesUnitScopeCode, parseUnitId } from '../lib/unitUtils';
import { createUnitArchiveSnapshot, downloadUnitArchive } from '../lib/backup';
import { logSecurityEvent } from '../lib/security';

interface UnitResetSectionProps {
  adminId: string;
  users: ManagedUser[];
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots: AvailabilitySlot[];
  onResetUnitData: (payload: {
    unitCode: string;
    confirmUnitCode: string;
    soldierAction: UnitSoldierResetAction;
  }) => Promise<UnitResetResult>;
}

function collectAvailableUnitCodes(
  users: ManagedUser[],
  requests: RequestRecord[],
  tracking: TrackingRecord[],
  slots: AvailabilitySlot[]
): string[] {
  const codes = new Set<string>();

  const addPrefixes = (raw?: string | null) => {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean || clean === 'ALL') return;
    const parsed = parseUnitId(clean);
    if (!parsed.isValid || !parsed.unitPrefix) return;
    // Add platoon, company, and battalion hierarchy levels (never ALL)
    const p = parsed.unitPrefix;
    for (let len = 1; len <= p.length; len += 1) {
      codes.add(p.slice(0, len));
    }
  };

  users.forEach((u) => {
    addPrefixes(u.unitCode);
    addPrefixes(u.userId);
  });
  requests.forEach((r) => addPrefixes(r.מזהה_חייל));
  tracking.forEach((t) => addPrefixes(t.מזהה_חייל));
  slots.forEach((s) => {
    if (s.assignedSoldierId) addPrefixes(s.assignedSoldierId);
  });

  return Array.from(codes).sort((a, b) => a.localeCompare(b));
}

export function UnitResetSection({
  adminId,
  users,
  requests,
  tracking,
  slots,
  onResetUnitData,
}: UnitResetSectionProps) {
  const unitOptions = useMemo(
    () => collectAvailableUnitCodes(users, requests, tracking, slots),
    [users, requests, tracking, slots]
  );

  const [selectedUnit, setSelectedUnit] = useState<string>(() => unitOptions[0] || '');
  const [archivedByUnit, setArchivedByUnit] = useState<
    Record<string, { jsonName: string; csvName: string; checksum: string; at: string }>
  >({});
  const [archiving, setArchiving] = useState(false);
  const [soldierAction, setSoldierAction] = useState<UnitSoldierResetAction>('reset_pins');
  const [confirmCode, setConfirmCode] = useState('');
  const [resetting, setResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastResult, setLastResult] = useState<UnitResetResult | null>(null);

  const effectiveUnit =
    selectedUnit && unitOptions.includes(selectedUnit) ? selectedUnit : unitOptions[0] || '';

  const summary = useMemo(() => {
    if (!effectiveUnit) {
      return {
        soldiers: 0,
        otherUsers: 0,
        protectedUsers: 0,
        requests: 0,
        tracking: 0,
        slots: 0,
      };
    }
    const matchingUsers = users.filter(
      (u) =>
        matchesUnitScopeCode(u.unitCode, effectiveUnit) ||
        matchesUnitScopeCode(u.userId, effectiveUnit)
    );
    const protectedUsers = matchingUsers.filter((u) => u.isProtected || u.role === 'אדמין').length;
    const soldiers = matchingUsers.filter(
      (u) => !u.isProtected && u.role === 'חייל'
    ).length;
    const otherUsers = matchingUsers.length - protectedUsers - soldiers;

    const reqCount = requests.filter((r) => matchesUnitScopeCode(r.מזהה_חייל, effectiveUnit)).length;
    const trkCount = tracking.filter((t) => matchesUnitScopeCode(t.מזהה_חייל, effectiveUnit)).length;
    const slotCount = slots.filter(
      (s) => s.status === 'משובץ' && matchesUnitScopeCode(s.assignedSoldierId, effectiveUnit)
    ).length;

    return {
      soldiers,
      otherUsers,
      protectedUsers,
      requests: reqCount,
      tracking: trkCount,
      slots: slotCount,
    };
  }, [effectiveUnit, users, requests, tracking, slots]);

  const archiveInfo = effectiveUnit ? archivedByUnit[effectiveUnit] : undefined;
  const confirmMatches =
    Boolean(effectiveUnit) && confirmCode.trim().toUpperCase() === effectiveUnit.toUpperCase();
  const canExecuteReset = Boolean(archiveInfo && confirmMatches && !resetting);

  async function handleExportArchive() {
    if (!effectiveUnit) return;
    setErrorMsg('');
    setLastResult(null);
    setArchiving(true);
    try {
      const snapshot = await createUnitArchiveSnapshot({
        unitCode: effectiveUnit,
        createdBy: adminId,
        users,
        requests,
        tracking,
        slots,
      });
      const files = downloadUnitArchive(snapshot, effectiveUnit);
      setArchivedByUnit((prev) => ({
        ...prev,
        [effectiveUnit]: {
          jsonName: files.jsonName,
          csvName: files.csvName,
          checksum: snapshot.checksumSha256,
          at: snapshot.createdAt,
        },
      }));
      logSecurityEvent(
        'UNIT_ARCHIVED',
        adminId,
        `יוצא ארכיון מסגרת ${effectiveUnit}: ${snapshot.counts.requests} בקשות, ${snapshot.counts.tracking} מעקבים, ${snapshot.counts.slots} סלוטים, ${snapshot.counts.users} משתמשים`,
        'info'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'שגיאה בהפקת ארכיון המסגרת');
    } finally {
      setArchiving(false);
    }
  }

  async function handleExecuteReset() {
    if (!effectiveUnit || !archiveInfo) {
      setErrorMsg('חובה לייצא קובץ ארכיון למסגרת לפני ביצוע איפוס.');
      return;
    }
    if (!confirmMatches) {
      setErrorMsg(`לאישור סופי יש להקליד במדויק את קוד המסגרת (${effectiveUnit}).`);
      return;
    }
    setErrorMsg('');
    setResetting(true);
    try {
      const res = await onResetUnitData({
        unitCode: effectiveUnit,
        confirmUnitCode: confirmCode.trim().toUpperCase(),
        soldierAction,
      });
      setLastResult(res);
      setConfirmCode('');
      setArchivedByUnit((prev) => {
        const copy = { ...prev };
        delete copy[effectiveUnit];
        return copy;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'שגיאה באיפוס נתוני המסגרת');
    } finally {
      setResetting(false);
    }
  }

  return (
    <section className="rounded-xl border border-amber-200 bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#0F172A]">
            <Archive className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
            <span>סיום קורס — ארכיון מסגרת ואיפוס נתוני מסגרת</span>
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
            מיועד לאדמין בלבד בסיום מחזור: הפקת ארכיון מסונן חתום (SHA-256) וניקוי נתוני המסגרת שנבחרה בלבד ללא פגיעה בשאר היחידה.
          </p>
        </div>
      </div>

      {unitOptions.length === 0 ? (
        <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
          לא נמצאו מסגרות פעילות (ללא ALL) במערכת.
        </p>
      ) : (
        <div className="space-y-4">
          {/* Unit selector + summary */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label
                htmlFor="resetUnitSelect"
                className="mb-1 block text-xs font-medium text-[#0F172A]"
              >
                בחירת מסגרת לסיום קורס (ללא ALL)
              </label>
              <select
                id="resetUnitSelect"
                value={effectiveUnit}
                onChange={(e) => {
                  setSelectedUnit(e.target.value);
                  setConfirmCode('');
                  setErrorMsg('');
                  setLastResult(null);
                }}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#1B365D]"
              >
                {unitOptions.map((code) => (
                  <option key={code} value={code}>
                    {code} · {formatUnitLabel(code) || `מסגרת ${code}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:col-span-8">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="text-[11px] text-[#64748B]">בקשות למחיקה</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {summary.requests}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="text-[11px] text-[#64748B]">מעקבים למחיקה</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {summary.tracking}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="text-[11px] text-[#64748B]">סלוטים לשחרור</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#1B365D] tabular-nums">
                  {summary.slots}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <div className="text-[11px] text-[#64748B]">חשבונות חיילים</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {summary.soldiers}
                </div>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#64748B]">
            חשבונות סגל/מפקדים במסגרת ({summary.otherUsers}) וחשבונות אדמין מוגנים ({summary.protectedUsers}) לא יימחקו ולא יושבתו.
          </p>

          {/* Step 1: Mandatory Archive */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold text-[#0F172A]">שלב 1 (חובה): ייצוא ארכיון מסגרת</div>
              {archiveInfo ? (
                <div className="flex items-center gap-1.5 text-[#15803D]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    הופקו <span className="font-mono">{archiveInfo.jsonName}</span> ו-<span className="font-mono">{archiveInfo.csvName}</span> · SHA-256:{' '}
                    <span className="font-mono">{archiveInfo.checksum.slice(0, 10)}…</span>
                  </span>
                </div>
              ) : (
                <div className="text-[#64748B]">
                  הורד קובץ JSON (חתום SHA-256) וקובץ CSV בעברית (UTF-8 BOM) לפני פתיחת כפתור האיפוס.
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={archiving || !effectiveUnit}
              onClick={() => void handleExportArchive()}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B365D] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-60"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              {archiving ? 'מפיק ארכיון...' : 'ייצא ארכיון מסגרת'}
            </button>
          </div>

          {/* Step 2: Soldier account handling + Double confirmation */}
          <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#991B1B]">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>שלב 2: טיפול בחשבונות חיילים ואישור כפול לאיפוס מסגרת {effectiveUnit}</span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs text-[#334155]">
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                <input
                  type="radio"
                  name="soldierResetAction"
                  value="reset_pins"
                  checked={soldierAction === 'reset_pins'}
                  onChange={() => setSoldierAction('reset_pins')}
                  className="mt-0.5 accent-[#1B365D]"
                />
                <span>
                  <strong className="block text-[#0F172A]">שמור מזהים לקורס הבא</strong>
                  <span className="text-[11px] text-[#64748B]">נקה ראשי תיבות ואפס PIN אקראי חדש.</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                <input
                  type="radio"
                  name="soldierResetAction"
                  value="disable"
                  checked={soldierAction === 'disable'}
                  onChange={() => setSoldierAction('disable')}
                  className="mt-0.5 accent-[#1B365D]"
                />
                <span>
                  <strong className="block text-[#0F172A]">השבת חשבונות חיילים</strong>
                  <span className="text-[11px] text-[#64748B]">חוסם התחברות תוך שמירת המזהים.</span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                <input
                  type="radio"
                  name="soldierResetAction"
                  value="delete"
                  checked={soldierAction === 'delete'}
                  onChange={() => setSoldierAction('delete')}
                  className="mt-0.5 accent-[#B91C1C]"
                />
                <span>
                  <strong className="block text-[#991B1B]">מחק חשבונות חיילים</strong>
                  <span className="text-[11px] text-[#64748B]">מסיר את חשבונות החיילים של המסגרת.</span>
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
              <div className="w-full sm:max-w-xs">
                <label
                  htmlFor="confirmResetUnitCode"
                  className="mb-1 block text-xs font-medium text-[#0F172A]"
                >
                  לאישור הקלד את קוד המסגרת (<span className="font-mono font-bold">{effectiveUnit}</span>):
                </label>
                <input
                  id="confirmResetUnitCode"
                  type="text"
                  dir="ltr"
                  value={confirmCode}
                  onChange={(e) => {
                    setConfirmCode(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder={effectiveUnit}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-left font-mono text-sm text-[#0F172A] focus:border-[#B91C1C]"
                />
              </div>

              <button
                type="button"
                disabled={!canExecuteReset}
                onClick={() => void handleExecuteReset()}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#B91C1C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {resetting ? 'מאפס מסגרת...' : `אפס את נתוני מסגרת ${effectiveUnit}`}
              </button>
            </div>

            {!archiveInfo && (
              <p className="flex items-center gap-1.5 text-[11px] text-[#B45309]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                כפתור האיפוס נעול עד להורדת ארכיון המסגרת בשלב 1.
              </p>
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          {lastResult && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950"
            >
              <strong className="font-semibold">איפוס מסגרת {lastResult.unitCode} הושלם בהצלחה: </strong>
              נמחקו {lastResult.deletedRequests} בקשות, {lastResult.deletedTracking} רשומות מעקב, שוחררו{' '}
              {lastResult.releasedSlots} סלוטים עתידיים וטופלו {lastResult.affectedUsers} חשבונות חיילים.
              {lastResult.protectedSkipped > 0
                ? ` (${lastResult.protectedSkipped} חשבונות מוגנים נשמרו ללא שינוי.)`
                : ''}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
