import { useMemo, useState, FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AvailabilitySlot,
  BackendConfig,
  ExportFormat,
  RequestRecord,
  TrackingRecord,
  TreatmentStatus,
  UrgencyLevel,
} from '../types';
import {
  computeDeadlines,
  downloadTextFile,
  formatHebrewDateTime,
  scanForm102Warnings,
  toDateTimeLocalInput,
  treatmentStatusLabel,
} from '../lib/dateUtils';
import {
  formatIdWithInitials,
  formatUnitLabel,
  matchesUnitFilter,
  parseUnitId,
} from '../lib/unitUtils';
import { getApprovalLabelColor } from '../lib/backend';
import { buildWhatsAppShareUrl } from '../lib/calendarUtils';
import { UnitFilterBar, UnitFilterValue } from './UnitFilterBar';
import { InfoTrigger } from './HelpContext';
import { ScheduleCalendarView } from './ScheduleCalendarView';

interface MedicViewProps {
  userId?: string;
  userPin?: string;
  backendConfig?: BackendConfig;
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots: AvailabilitySlot[];
  initialsMap?: Record<string, string>;
  isLocalMode: boolean;
  busyReqId: string | null;
  onAddSlot: (payload: { date: string; startTime: string; endTime: string }) => Promise<void>;
  onDeleteSlot: (slotId: string) => Promise<void>;
  onSaveFollowUp: (payload: {
    soldierId: string;
    status: TreatmentStatus;
    fixedAppointment: string;
    urgency: UrgencyLevel;
    adminNote: string;
  }) => Promise<void>;
  onAssignRequest: (reqId: string, slotId?: string) => Promise<void>;
  onExport: (format: ExportFormat) => Promise<string>;
}

export function MedicView({
  userId,
  userPin,
  backendConfig,
  requests,
  tracking,
  slots,
  initialsMap,
  isLocalMode,
  busyReqId,
  onAddSlot,
  onDeleteSlot,
  onSaveFollowUp,
  onAssignRequest,
  onExport,
}: MedicViewProps) {
  // Slot form
  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotStart, setSlotStart] = useState('14:00');
  const [slotEnd, setSlotEnd] = useState('14:30');
  const [addingSlot, setAddingSlot] = useState(false);

  // Follow-up form
  const [trkSoldierId, setTrkSoldierId] = useState('');
  const [trkStatus, setTrkStatus] = useState<TreatmentStatus>('הפניה_חיצונית');
  const [trkAppt, setTrkAppt] = useState('');
  const [trkUrgency, setTrkUrgency] = useState<UrgencyLevel>('רגילה');
  const [trkNote, setTrkNote] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  // Export state
  const [exportOutput, setExportOutput] = useState('');
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Slot selection per request
  const [selectedSlotByReq, setSelectedSlotByReq] = useState<Record<string, string>>({});
  const [unitFilter, setUnitFilter] = useState<UnitFilterValue>({
    battalion: '',
    company: '',
    platoon: '',
  });

  const freeSlots = useMemo(() => slots.filter((s) => s.status === 'פנוי'), [slots]);
  const noteWarnings = useMemo(() => scanForm102Warnings(trkNote), [trkNote]);

  const filteredRequests = useMemo(
    () => requests.filter((r) => matchesUnitFilter(r.מזהה_חייל, unitFilter)),
    [requests, unitFilter]
  );

  const filteredTracking = useMemo(
    () => tracking.filter((t) => matchesUnitFilter(t.מזהה_חייל, unitFilter)),
    [tracking, unitFilter]
  );

  const filteredSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          s.status === 'פנוי' ||
          !s.assignedSoldierId ||
          matchesUnitFilter(s.assignedSoldierId, unitFilter)
      ),
    [slots, unitFilter]
  );

  const previewDeadlines = useMemo(
    () => computeDeadlines(trkStatus, trkAppt),
    [trkStatus, trkAppt]
  );

  async function handleAddSlot(e: FormEvent) {
    e.preventDefault();
    if (!slotDate || !slotStart || !slotEnd) return;
    setAddingSlot(true);
    try {
      await onAddSlot({ date: slotDate, startTime: slotStart, endTime: slotEnd });
    } finally {
      setAddingSlot(false);
    }
  }

  async function handleSaveFollowUp(e: FormEvent) {
    e.preventDefault();
    if (!trkSoldierId.trim()) return;
    setSavingFollowUp(true);
    try {
      await onSaveFollowUp({
        soldierId: trkSoldierId.trim().toUpperCase(),
        status: trkStatus,
        fixedAppointment: trkAppt,
        urgency: trkUrgency,
        adminNote: trkNote.trim(),
      });
      setTrkNote('');
    } finally {
      setSavingFollowUp(false);
    }
  }

  function loadTrackingIntoForm(record: TrackingRecord) {
    setTrkSoldierId(record.מזהה_חייל);
    setTrkStatus(record.סטטוס_טיפול);
    setTrkAppt(toDateTimeLocalInput(record.מועד_תור_קבוע));
    setTrkUrgency(record.דרגת_דחיפות);
    setTrkNote(record.הערה_מנהלתית || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function buildCommanderReminderText(record: TrackingRecord): string {
    const idLabel = formatIdWithInitials(record.מזהה_חייל, initialsMap);
    const unitLabel = formatUnitLabel(record.מזהה_חייל);
    const deadlineLine = record.מועד_תור_קבוע
      ? `מועד תור קבוע: ${formatHebrewDateTime(record.מועד_תור_קבוע)}`
      : record.יעד_גג_14_יום
      ? `יעד גג 14 יום: ${formatHebrewDateTime(record.יעד_גג_14_יום)}`
      : 'מועד טרם נקבע';

    const lines = [
      'תזכורת חופ״ל למפקד (בלמ״ס — טופס 102)',
      unitLabel ? `מסגרת: ${unitLabel}` : '',
      `מזהה: ${idLabel}`,
      `סטטוס: ${treatmentStatusLabel(record.סטטוס_טיפול)}`,
      `דחיפות: ${record.דרגת_דחיפות}`,
      deadlineLine,
      record.יעד_החזרת_ממצאים_48_שעות
        ? `יעד החזרת ממצאים (48 ש׳): ${formatHebrewDateTime(record.יעד_החזרת_ממצאים_48_שעות)}`
        : '',
      'לזיהוי שמי — יש להצליב מול מפתח הזיהוי במחשב הסגור בלבד.',
    ].filter(Boolean);

    return lines.join('\n');
  }

  async function handleExport(format: ExportFormat) {
    setExporting(true);
    try {
      const text = await onExport(format);
      setExportOutput(text);
      if (format === 'CSV' || format === 'TSV') {
        const day = new Date().toISOString().slice(0, 10);
        downloadTextFile(`hofel_export_${day}.${format.toLowerCase()}`, text);
      }
    } finally {
      setExporting(false);
    }
  }

  async function handleCopyOutput() {
    if (!exportOutput) return;
    await navigator.clipboard.writeText(exportOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      {/* Top 2-column operational console */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Add Availability Slot */}
        <section className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">
              הוספת סלוט זמינות ליומן חופ״ל
            </h2>
            <InfoTrigger topicId="medic-slots" label="הסבר על ניהול סלוטים" />
          </div>

          <form onSubmit={handleAddSlot} className="mt-4 space-y-3">
            <div>
              <label htmlFor="slotDate" className="mb-1 block text-xs font-medium text-[#0F172A]">
                תאריך
              </label>
              <input
                id="slotDate"
                type="date"
                value={slotDate}
                onChange={(e) => setSlotDate(e.target.value)}
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="slotStart" className="mb-1 block text-xs font-medium text-[#0F172A]">
                  שעת התחלה
                </label>
                <input
                  id="slotStart"
                  type="time"
                  value={slotStart}
                  onChange={(e) => setSlotStart(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="slotEnd" className="mb-1 block text-xs font-medium text-[#0F172A]">
                  שעת סיום
                </label>
                <input
                  id="slotEnd"
                  type="time"
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={addingSlot}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {addingSlot ? 'מוסיף...' : 'הוסף סלוט פנוי'}
            </button>
          </form>

          {/* Compact Slot List */}
          {slots.length > 0 && (
            <div className="mt-5 flex-1 border-t border-[#E2E8F0] pt-4">
              <div className="mb-2 flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[#0F172A]">יומן סלוטים</span>
                <span className="text-[#64748B] tabular-nums">
                  {freeSlots.length} פנויים / {slots.length} סה״כ
                </span>
              </div>
              <div className="max-h-48 divide-y divide-[#F1F5F9] overflow-y-auto text-xs">
                {slots.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0 font-mono text-[#0F172A] tabular-nums">
                      <span className="font-semibold">{s.id}</span>
                      <span className="mx-1.5 text-[#CBD5E1]" aria-hidden="true">·</span>
                      <span>
                        {s.date.slice(5)} {s.startTime}–{s.endTime}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={
                          s.status === 'פנוי'
                            ? 'font-medium text-[#15803D]'
                            : 'text-[#64748B]'
                        }
                      >
                        {s.status === 'פנוי'
                          ? 'פנוי'
                          : s.assignedSoldierId
                          ? formatIdWithInitials(s.assignedSoldierId, initialsMap)
                          : 'משובץ'}
                      </span>
                      {isLocalMode && s.status === 'פנוי' && (
                        <button
                          type="button"
                          onClick={() => onDeleteSlot(s.id)}
                          aria-label={`מחק סלוט ${s.id}`}
                          className="text-[#94A3B8] transition-colors hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Follow-up & Referral Editor */}
        <section className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">
              עדכון קבלת חייל / הפניה להמשך טיפול
            </h2>
            <InfoTrigger topicId="medic-slots" label="הסבר על יעדי 14 יום ו-48 שעות" />
          </div>

          <form onSubmit={handleSaveFollowUp} className="mt-4 flex flex-1 flex-col space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="trkSoldierId" className="mb-1 block text-xs font-medium text-[#0F172A]">
                  מזהה חייל
                </label>
                <input
                  id="trkSoldierId"
                  type="text"
                  value={trkSoldierId}
                  onChange={(e) => setTrkSoldierId(e.target.value)}
                  placeholder="121-04"
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A]"
                />
                {trkSoldierId.trim() && (
                  <p
                    className={`mt-1 text-[11px] ${
                      parseUnitId(trkSoldierId).isValid ? 'text-[#15803D]' : 'text-[#64748B]'
                    }`}
                  >
                    {initialsMap?.[trkSoldierId.trim().toUpperCase()]
                      ? `${formatIdWithInitials(trkSoldierId.trim().toUpperCase(), initialsMap)} · `
                      : ''}
                    {formatUnitLabel(trkSoldierId) || 'פורמט: [גדוד][פלוגה][מחלקה]-XX (לדוגמה: 121-04)'}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="trkStatus" className="mb-1 block text-xs font-medium text-[#0F172A]">
                  סטטוס המשך טיפול
                </label>
                <select
                  id="trkStatus"
                  value={trkStatus}
                  onChange={(e) => setTrkStatus(e.target.value as TreatmentStatus)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
                >
                  <option value="סגור">סגור (ללא המשך)</option>
                  <option value="מעקב_חופל">מעקב חופ״ל</option>
                  <option value="רופא_יחידה">רופא יחידה</option>
                  <option value="הפניה_חיצונית">הפניה חיצונית / מומחה</option>
                </select>
              </div>

              <div>
                <label htmlFor="trkAppt" className="mb-1 block text-xs font-medium text-[#0F172A]">
                  מועד תור קבוע
                </label>
                <input
                  id="trkAppt"
                  type="datetime-local"
                  value={trkAppt}
                  onChange={(e) => setTrkAppt(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="trkUrgency" className="mb-1 block text-xs font-medium text-[#0F172A]">
                  דרגת דחיפות
                </label>
                <select
                  id="trkUrgency"
                  value={trkUrgency}
                  onChange={(e) => setTrkUrgency(e.target.value as UrgencyLevel)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
                >
                  <option value="רגילה">רגילה</option>
                  <option value="בינונית">בינונית</option>
                  <option value="דחופה">דחופה</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="trkNote" className="mb-1 block text-xs font-medium text-[#0F172A]">
                הערה מנהלתית
              </label>
              <input
                id="trkNote"
                type="text"
                value={trkNote}
                onChange={(e) => setTrkNote(e.target.value)}
                placeholder="לדוגמה: נדרשת הסעה / ימי ב׳ עד 05/01"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A]"
              />
            </div>

            {noteWarnings.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                <ul className="space-y-0.5">
                  {noteWarnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Live computed SLA preview */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#475569]">
              {trkStatus === 'סגור' ? (
                <span>סגירת טיפול — לא יישלחו יעדי 14 יום או 48 שעות.</span>
              ) : previewDeadlines.deadline48Hours ? (
                <span>
                  מועד קבוע יינעל לתורנויות · יעד החזרת ממצאים (48 ש׳):{' '}
                  <strong className="font-mono text-[#0F172A] tabular-nums">
                    {formatHebrewDateTime(previewDeadlines.deadline48Hours)}
                  </strong>
                </span>
              ) : (
                <span>
                  אין מועד קבוע · יעד גג לביצוע (14 יום):{' '}
                  <strong className="font-mono text-[#0F172A] tabular-nums">
                    {formatHebrewDateTime(previewDeadlines.deadline14Days)}
                  </strong>
                </span>
              )}
            </div>

            <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2 text-xs text-[#64748B]">
                {tracking.slice(0, 4).map((t) => (
                  <button
                    key={t.מזהה_חייל}
                    type="button"
                    onClick={() => loadTrackingIntoForm(t)}
                    className="font-mono underline-offset-4 hover:text-[#1B365D] hover:underline"
                  >
                    ערוך {formatIdWithInitials(t.מזהה_חייל, initialsMap)}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                disabled={savingFollowUp}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#1B365D] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-60"
              >
                {savingFollowUp ? 'שומר...' : 'שמור ועדכן מעקב'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Unit Hierarchy Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-5 py-3.5">
        <span className="text-xs font-semibold text-[#0F172A]">
          סינון מסגרת
        </span>
        <UnitFilterBar value={unitFilter} onChange={setUnitFilter} />
      </div>

      {/* Weekly / Daily Schedule Calendar */}
      <ScheduleCalendarView
        slots={filteredSlots}
        tracking={filteredTracking}
        requests={requests}
        initialsMap={initialsMap}
        infoTopicId="calendar-schedule"
        unitFilter={unitFilter}
        currentUserId={userId}
        userPin={userPin}
        backendConfig={backendConfig}
        isLocalMode={isLocalMode}
        onEditTracking={loadTrackingIntoForm}
        onDeleteSlot={onDeleteSlot}
      />

      {/* All Requests */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h3 className="text-base font-semibold text-[#0F172A]">
            כלל הבקשות ושיבוץ ידני
          </h3>
          <span className="text-xs text-[#64748B] tabular-nums">
            {filteredRequests.length} בקשות
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">מזהה בקשה</th>
                <th className="py-2.5 px-3 font-medium">מזהה חייל</th>
                <th className="py-2.5 px-3 font-medium">ערוץ</th>
                <th className="py-2.5 px-3 font-medium">סוג</th>
                <th className="py-2.5 px-3 font-medium">סטטוס אישור</th>
                <th className="py-2.5 px-3 font-medium">סלוט משובץ</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">שיבוץ ידני</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#64748B]">
                    אין בקשות רשומות התואמות לסינון המסגרת.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((r) => {
                  const chosen = selectedSlotByReq[r.מזהה_בקשה] || '';
                  const isBusy = busyReqId === r.מזהה_בקשה;
                  return (
                    <tr key={r.מזהה_בקשה} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 pl-3 pr-2 font-mono text-xs text-[#475569] tabular-nums">
                        {r.מזהה_בקשה}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                          {formatIdWithInitials(r.מזהה_חייל, initialsMap)}
                        </div>
                        {formatUnitLabel(r.מזהה_חייל) && (
                          <div className="mt-0.5 text-[11px] text-[#64748B]">
                            {formatUnitLabel(r.מזהה_חייל)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#64748B]">{r.ערוץ_קלט}</td>
                      <td
                        className={`py-3 px-3 text-xs font-semibold ${
                          r.סוג_בקשה === 'דחוף' ? 'text-[#B91C1C]' : 'text-[#334155]'
                        }`}
                      >
                        {r.סוג_בקשה}
                      </td>
                      <td
                        className={`py-3 px-3 text-xs font-semibold ${getApprovalLabelColor(
                          r.סטטוס_אישור_מפקד
                        )}`}
                      >
                        {r.סטטוס_אישור_מפקד}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#334155] tabular-nums">
                        {r.מזהה_סלוט_משובץ || '—'}
                      </td>
                      <td className="py-3 pr-3 pl-2">
                        {r.סטטוס_אישור_מפקד === 'ממתין' ? (
                          <div className="flex items-center gap-2">
                            {freeSlots.length > 0 && (
                              <select
                                aria-label={`סלוט עבור ${r.מזהה_בקשה}`}
                                value={chosen}
                                onChange={(e) =>
                                  setSelectedSlotByReq((prev) => ({
                                    ...prev,
                                    [r.מזהה_בקשה]: e.target.value,
                                  }))
                                }
                                className="max-w-[130px] rounded-md border border-[#CBD5E1] bg-white px-2 py-1 font-mono text-xs text-[#0F172A]"
                              >
                                <option value="">הקרוב ביותר</option>
                                {freeSlots.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.date.slice(5)} {s.startTime}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onAssignRequest(r.מזהה_בקשה, chosen || undefined)}
                              className="whitespace-nowrap rounded-md bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-60"
                            >
                              {isBusy ? 'משבץ...' : 'שבץ'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#64748B]">
                            {r.סטטוס_אישור_מפקד === 'אושר' ? 'שובץ' : 'נסגר'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Active Follow-ups quick table */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <h3 className="mb-3 text-base font-semibold text-[#0F172A]">רשומות מעקב פעילות</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">מזהה חייל</th>
                <th className="py-2.5 px-3 font-medium">סטטוס</th>
                <th className="py-2.5 px-3 font-medium">דחיפות</th>
                <th className="py-2.5 px-3 font-medium">מועד קבוע / יעד 14 יום</th>
                <th className="py-2.5 px-3 font-medium">הערה מנהלתית</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">פעולה</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredTracking.map((t) => (
                <tr key={t.מזהה_חייל} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 pl-3 pr-2">
                    <div className="font-mono text-sm font-semibold text-[#0F172A]">
                      {formatIdWithInitials(t.מזהה_חייל, initialsMap)}
                    </div>
                    {formatUnitLabel(t.מזהה_חייל) && (
                      <div className="mt-0.5 text-[11px] text-[#64748B]">
                        {formatUnitLabel(t.מזהה_חייל)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs text-[#334155]">
                    {treatmentStatusLabel(t.סטטוס_טיפול)}
                  </td>
                  <td className="py-3 px-3 text-xs font-medium text-[#334155]">
                    {t.דרגת_דחיפות}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-[#334155] tabular-nums">
                    {t.מועד_תור_קבוע
                      ? formatHebrewDateTime(t.מועד_תור_קבוע)
                      : t.יעד_גג_14_יום
                      ? `גג: ${formatHebrewDateTime(t.יעד_גג_14_יום)}`
                      : '—'}
                  </td>
                  <td className="py-3 px-3 text-xs text-[#475569]">
                    {t.הערה_מנהלתית || '—'}
                  </td>
                  <td className="py-3 pr-3 pl-2">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => loadTrackingIntoForm(t)}
                        className="text-xs font-medium text-[#1B365D] underline-offset-4 hover:underline"
                      >
                        טען לעריכה
                      </button>
                      {t.סטטוס_טיפול !== 'סגור' && (
                        <a
                          href={buildWhatsAppShareUrl(buildCommanderReminderText(t))}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="פתח הודעת תזכורת בלמ״ס ב-WhatsApp של החופ״ל לבחירת המפקד"
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#15803D]/35 bg-[#F0FDF4] px-2 py-1 text-[11px] font-semibold text-[#15803D] transition-colors hover:border-[#15803D] hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          תזכורת WhatsApp
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* End-of-day Export */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-[#0F172A]">
                ייצוא סוף יום להזנה במערכת הצבאית
              </h3>
              <InfoTrigger topicId="medic-slots" label="הסבר על ייצוא נתונים" />
            </div>
          </div>
          {exportOutput && (
            <button
              type="button"
              onClick={handleCopyOutput}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:border-[#1B365D]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? 'הועתק' : 'העתק פלט'}
            </button>
          )}
        </div>

        <div className="mb-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('COPY')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-60"
          >
            הפק טקסט Copy-Ready
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('TSV')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1B365D] bg-white px-4 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            הורד TSV (מופרד טאב)
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('CSV')}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1B365D] bg-white px-4 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-[#F8FAFC] disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            הורד CSV (מופרד פסיק)
          </button>
        </div>

        <textarea
          value={exportOutput}
          readOnly
          rows={6}
          placeholder="כאן יופיע הפלט להעתקה למערכת הרשמית..."
          className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 font-mono text-xs leading-relaxed text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8]"
        />
      </section>
    </div>
  );
}
