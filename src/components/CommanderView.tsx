import { useMemo, useState } from 'react';
import { Check, Lock, Search, X } from 'lucide-react';
import { AvailabilitySlot, BackendConfig, RequestRecord, TrackingRecord } from '../types';
import {
  evaluateDeadline,
  formatHebrewDateTime,
  treatmentStatusLabel,
} from '../lib/dateUtils';
import { formatIdWithInitials, formatUnitLabel, matchesUnitFilter } from '../lib/unitUtils';
import { UnitFilterBar, UnitFilterValue } from './UnitFilterBar';
import { InfoTrigger } from './HelpContext';
import { ScheduleCalendarView } from './ScheduleCalendarView';

interface CommanderViewProps {
  userId?: string;
  userPin?: string;
  backendConfig?: BackendConfig;
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  slots?: AvailabilitySlot[];
  initialsMap?: Record<string, string>;
  busyReqId: string | null;
  onApprove: (reqId: string, slotId?: string) => Promise<void>;
  onReject: (reqId: string) => Promise<void>;
  allowReject?: boolean;
}

export function CommanderView({
  userId,
  userPin,
  backendConfig,
  requests,
  tracking,
  slots = [],
  initialsMap,
  busyReqId,
  onApprove,
  onReject,
  allowReject = true,
}: CommanderViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'דחוף' | 'שגרה' | 'מעקב'>('all');
  const [unitFilter, setUnitFilter] = useState<UnitFilterValue>({
    battalion: '',
    company: '',
    platoon: '',
  });
  const [selectedSlotByReq, setSelectedSlotByReq] = useState<Record<string, string>>({});

  const freeSlots = useMemo(
    () => slots.filter((s) => s.status === 'פנוי'),
    [slots]
  );

  const pendingRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests
      .filter((r) => r.סטטוס_אישור_מפקד === 'ממתין')
      .filter((r) => (typeFilter === 'all' ? true : r.סוג_בקשה === typeFilter))
      .filter((r) => matchesUnitFilter(r.מזהה_חייל, unitFilter))
      .filter((r) =>
        q
          ? r.מזהה_חייל.toLowerCase().includes(q) ||
            r.מזהה_בקשה.toLowerCase().includes(q) ||
            r.אילוצי_זמינות.toLowerCase().includes(q)
          : true
      );
  }, [requests, search, typeFilter, unitFilter]);

  const filteredTracking = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tracking
      .filter((t) => matchesUnitFilter(t.מזהה_חייל, unitFilter))
      .filter((t) =>
        q
          ? t.מזהה_חייל.toLowerCase().includes(q) ||
            (t.הערה_מנהלתית || '').toLowerCase().includes(q)
          : true
      );
  }, [tracking, search, unitFilter]);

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

  const kpis = useMemo(() => {
    const pendingCount = requests.filter((r) => r.סטטוס_אישור_מפקד === 'ממתין').length;
    const urgentCount = requests.filter(
      (r) => r.סטטוס_אישור_מפקד === 'ממתין' && r.סוג_בקשה === 'דחוף'
    ).length;
    const lockedCount = tracking.filter(
      (t) => Boolean(t.מועד_תור_קבוע) && t.סטטוס_טיפול !== 'סגור'
    ).length;
    const near14Count = tracking.filter((t) => {
      const s = evaluateDeadline(t.יעד_גג_14_יום);
      return s.state === 'soon' || s.state === 'overdue';
    }).length;
    return { pendingCount, urgentCount, lockedCount, near14Count };
  }, [requests, tracking]);

  return (
    <div className="space-y-6">
      {/* Real Computed KPI Strip */}
      <section className="grid grid-cols-2 divide-y divide-[#E2E8F0] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white sm:grid-cols-4 sm:divide-x sm:divide-x-reverse sm:divide-y-0">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">ממתינות לאישור</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#0F172A] tabular-nums">
            {kpis.pendingCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">בקשות דחופות פתוחות</p>
          <p
            className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
              kpis.urgentCount > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
            }`}
          >
            {kpis.urgentCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">תורים קבועים (נעולים)</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#1B365D] tabular-nums">
            {kpis.lockedCount}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-[#64748B]">יעד 14 יום קרוב / חריגה</p>
          <p
            className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
              kpis.near14Count > 0 ? 'text-[#B45309]' : 'text-[#0F172A]'
            }`}
          >
            {kpis.near14Count}
          </p>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="חיפוש לפי מזהה חייל או בקשה..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 pr-9 pl-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1B365D]"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#E2E8F0]/70 p-1">
            {(['all', 'דחוף', 'מעקב', 'שגרה'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTypeFilter(item)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  typeFilter === item
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {item === 'all' ? 'הכל' : item}
              </button>
            ))}
          </div>
        </div>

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
        isLocalMode={backendConfig?.mode === 'local'}
      />

      {/* Pending Approvals */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#0F172A]">
              בקשות פקודים הממתינות לאישור
            </h2>
            <InfoTrigger topicId="commander-approve" label="הסבר על אישור בקשות ושיבוץ סלוטים" />
          </div>
          <span className="text-xs text-[#64748B] tabular-nums">
            {freeSlots.length > 0 ? `${freeSlots.length} סלוטים פנויים` : 'ללא סלוטים פנויים'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">מזהה בקשה</th>
                <th className="py-2.5 px-3 font-medium">מזהה חייל</th>
                <th className="py-2.5 px-3 font-medium">סוג</th>
                <th className="py-2.5 px-3 font-medium">ערוץ</th>
                <th className="py-2.5 px-3 font-medium">אילוצים</th>
                <th className="py-2.5 px-3 font-medium">תאריך פנייה</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">אישור ושיבוץ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {pendingRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#64748B]">
                    אין בקשות ממתינות לאישור התואמות לסינון הנוכחי.
                  </td>
                </tr>
              ) : (
                pendingRequests.map((r) => {
                  const chosenSlot = selectedSlotByReq[r.מזהה_בקשה] || '';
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
                      <td
                        className={`py-3 px-3 text-xs font-semibold ${
                          r.סוג_בקשה === 'דחוף'
                            ? 'text-[#B91C1C]'
                            : r.סוג_בקשה === 'מעקב'
                            ? 'text-[#B45309]'
                            : 'text-[#334155]'
                        }`}
                      >
                        {r.סוג_בקשה}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#64748B]">{r.ערוץ_קלט}</td>
                      <td className="py-3 px-3 text-[#334155]">{r.אילוצי_זמינות}</td>
                      <td className="py-3 px-3 text-xs text-[#64748B] tabular-nums">
                        {formatHebrewDateTime(r.תאריך_בקשה)}
                      </td>
                      <td className="py-3 pr-3 pl-2">
                        <div className="flex items-center gap-2">
                          {freeSlots.length > 0 && (
                            <select
                              aria-label={`בחירת סלוט עבור ${r.מזהה_בקשה}`}
                              value={chosenSlot}
                              onChange={(e) =>
                                setSelectedSlotByReq((prev) => ({
                                  ...prev,
                                  [r.מזהה_בקשה]: e.target.value,
                                }))
                              }
                              className="max-w-[140px] rounded-md border border-[#CBD5E1] bg-white px-2 py-1.5 font-mono text-xs text-[#0F172A]"
                            >
                              <option value="">אוטומטי</option>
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
                            onClick={() => onApprove(r.מזהה_בקשה, chosenSlot || undefined)}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            {isBusy ? 'משבץ...' : 'אשר ושבץ'}
                          </button>
                          {allowReject && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onReject(r.מזהה_בקשה)}
                              title="דחה בקשה"
                              aria-label={`דחה בקשה ${r.מזהה_בקשה}`}
                              className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md border border-[#CBD5E1] bg-white text-[#64748B] transition-colors hover:border-[#B91C1C] hover:text-[#B91C1C] disabled:opacity-60"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Subordinates Tracking */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-[#0F172A]">
              ריכוז תורים, הפניות והנחיות מנהלתיות של הפקודים
            </h3>
            <InfoTrigger topicId="commander-approve" label="הסבר על מעקב מועדים נעולים" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">מזהה חייל</th>
                <th className="py-2.5 px-3 font-medium">סטטוס טיפול</th>
                <th className="py-2.5 px-3 font-medium">מועד תור קבוע</th>
                <th className="py-2.5 px-3 font-medium">דחיפות</th>
                <th className="py-2.5 px-3 font-medium">יעד 14 יום</th>
                <th className="py-2.5 px-3 font-medium">ממצאים (48 ש׳)</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">הערה מנהלתית</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredTracking.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#64748B]">
                    אין מעקבים פעילים בקרב פקודיך.
                  </td>
                </tr>
              ) : (
                filteredTracking.map((t) => {
                  const sla14 = evaluateDeadline(t.יעד_גג_14_יום);
                  return (
                    <tr key={t.מזהה_חייל} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 pl-3 pr-2">
                        <div className="font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                          {formatIdWithInitials(t.מזהה_חייל, initialsMap)}
                        </div>
                        {formatUnitLabel(t.מזהה_חייל) && (
                          <div className="mt-0.5 text-[11px] text-[#64748B]">
                            {formatUnitLabel(t.מזהה_חייל)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-[#334155]">
                        {treatmentStatusLabel(t.סטטוס_טיפול)}
                      </td>
                      <td className="py-3 px-3 text-xs tabular-nums">
                        {t.מועד_תור_קבוע ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B365D]">
                            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{formatHebrewDateTime(t.מועד_תור_קבוע)}</span>
                          </span>
                        ) : (
                          <span className="text-[#64748B]">טרם נקבע מועד</span>
                        )}
                      </td>
                      <td
                        className={`py-3 px-3 text-xs font-semibold ${
                          t.דרגת_דחיפות === 'דחופה'
                            ? 'text-[#B91C1C]'
                            : t.דרגת_דחיפות === 'בינונית'
                            ? 'text-[#B45309]'
                            : 'text-[#475569]'
                        }`}
                      >
                        {t.דרגת_דחיפות}
                      </td>
                      <td className="py-3 px-3 text-xs tabular-nums">
                        {t.יעד_גג_14_יום ? (
                          <div className="flex flex-col">
                            <span className="text-[#0F172A]">
                              {formatHebrewDateTime(t.יעד_גג_14_יום)}
                            </span>
                            <span
                              className={
                                sla14.state === 'overdue'
                                  ? 'font-semibold text-[#B91C1C]'
                                  : sla14.state === 'soon'
                                  ? 'font-semibold text-[#B45309]'
                                  : 'text-[#64748B]'
                              }
                            >
                              {sla14.label}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#475569] tabular-nums">
                        {formatHebrewDateTime(t.יעד_החזרת_ממצאים_48_שעות)}
                      </td>
                      <td className="py-3 pr-3 pl-2 text-[#475569]">
                        {t.הערה_מנהלתית || '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
