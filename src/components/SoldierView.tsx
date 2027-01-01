import { useState, FormEvent, useMemo } from 'react';
import { Send, AlertTriangle, CalendarCheck, Clock } from 'lucide-react';
import { RequestRecord, RequestType, TrackingRecord } from '../types';
import {
  evaluateDeadline,
  formatHebrewDateTime,
  scanForm102Warnings,
  treatmentStatusLabel,
} from '../lib/dateUtils';
import { formatIdWithInitials, formatUnitLabel, parseUnitId } from '../lib/unitUtils';
import { getApprovalLabelColor } from '../lib/backend';
import { InfoTrigger } from './HelpContext';

interface SoldierViewProps {
  userId: string;
  requests: RequestRecord[];
  tracking: TrackingRecord[];
  initialsMap?: Record<string, string>;
  submitting: boolean;
  onSubmitRequest: (payload: {
    soldierId: string;
    requestType: RequestType;
    constraints: string;
  }) => Promise<void>;
}

export function SoldierView({
  userId,
  requests,
  tracking,
  initialsMap,
  submitting,
  onSubmitRequest,
}: SoldierViewProps) {
  const [soldierId, setSoldierId] = useState(userId);
  const [requestType, setRequestType] = useState<RequestType>('שגרה');
  const [constraints, setConstraints] = useState('');

  const warnings = useMemo(() => scanForm102Warnings(constraints), [constraints]);

  const myRequests = useMemo(
    () =>
      requests.filter(
        (r) => String(r.מזהה_חייל).toUpperCase() === String(userId).toUpperCase()
      ),
    [requests, userId]
  );

  const myTracking = useMemo(
    () =>
      tracking.filter(
        (t) => String(t.מזהה_חייל).toUpperCase() === String(userId).toUpperCase()
      ),
    [tracking, userId]
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!soldierId.trim()) return;
    await onSubmitRequest({
      soldierId: soldierId.trim().toUpperCase(),
      requestType,
      constraints: constraints.trim(),
    });
    setConstraints('');
    setRequestType('שגרה');
  }

  return (
    <div className="space-y-6">
      {/* Request Submission Form */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-[#0F172A]">הגשת בקשה למפגש חופ״ל</h2>
            <InfoTrigger topicId="soldier-request" label="הסבר על הגשת בקשה" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-3">
              <label
                htmlFor="reqSoldierId"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                מזהה חייל
              </label>
              <input
                id="reqSoldierId"
                type="text"
                value={soldierId}
                onChange={(e) => setSoldierId(e.target.value)}
                placeholder="121-04"
                required
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 font-mono text-sm text-[#0F172A] focus:border-[#1B365D]"
              />
              {soldierId.trim() && (
                <p
                  className={`mt-1 text-[11px] ${
                    parseUnitId(soldierId).isValid ? 'text-[#15803D]' : 'text-[#64748B]'
                  }`}
                >
                  {initialsMap?.[soldierId.trim().toUpperCase()]
                    ? `${formatIdWithInitials(soldierId.trim().toUpperCase(), initialsMap)} · `
                    : ''}
                  {formatUnitLabel(soldierId) || 'פורמט: [גדוד][פלוגה][מחלקה]-XX (לדוגמה: 121-04)'}
                </p>
              )}
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="reqType"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                סוג בקשה
              </label>
              <select
                id="reqType"
                value={requestType}
                onChange={(e) => setRequestType(e.target.value as RequestType)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#1B365D]"
              >
                <option value="שגרה">שגרה</option>
                <option value="מעקב">מעקב (ימי ב׳/ג׳ / המשך טיפול)</option>
                <option value="דחוף">דחוף (התראה מיידית לחופ״ל)</option>
              </select>
            </div>

            <div className="md:col-span-5">
              <label
                htmlFor="reqConstraints"
                className="mb-1.5 block text-sm font-medium text-[#0F172A]"
              >
                אילוצי זמינות (לו״ז / משמרות)
              </label>
              <input
                id="reqConstraints"
                type="text"
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="לדוגמה: פנוי אחה״צ / לא בזמן שמירה"
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1B365D]"
              />
            </div>
          </div>

          {warnings.length > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <ul className="space-y-1">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {requestType === 'דחוף' ? (
              <span className="text-xs font-medium text-[#B91C1C]">
                בקשה דחופה מייצרת התראה מיידית גם לחופ״ל.
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#15803D] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#166534] disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'שולח...' : 'שלח בקשה לאישור מפקד'}
            </button>
          </div>
        </form>
      </section>

      {/* Personal Requests */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-[#0F172A]">הבקשות והתורים שלי</h3>
            <InfoTrigger topicId="soldier-tracking" label="הסבר על מעקב בקשות ותורים" />
          </div>
          <span className="text-xs text-[#64748B] tabular-nums">
            {myRequests.length} בקשות
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">מזהה בקשה</th>
                <th className="py-2.5 px-3 font-medium">תאריך</th>
                <th className="py-2.5 px-3 font-medium">סוג</th>
                <th className="py-2.5 px-3 font-medium">אילוצי זמינות</th>
                <th className="py-2.5 px-3 font-medium">אישור מפקד</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">סלוט משובץ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {myRequests.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[#64748B]">
                    אין בקשות פתוחות כרגע. ניתן להגיש בקשה חדשה בטופס למעלה.
                  </td>
                </tr>
              ) : (
                myRequests.map((r) => (
                  <tr key={r.מזהה_בקשה} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pl-3 pr-2 font-mono text-xs text-[#0F172A] tabular-nums">
                      {r.מזהה_בקשה}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#475569] tabular-nums">
                      {formatHebrewDateTime(r.תאריך_בקשה)}
                    </td>
                    <td
                      className={`py-3 px-3 text-xs font-semibold ${
                        r.סוג_בקשה === 'דחוף' ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                      }`}
                    >
                      {r.סוג_בקשה}
                    </td>
                    <td className="py-3 px-3 text-[#334155]">{r.אילוצי_זמינות}</td>
                    <td
                      className={`py-3 px-3 text-xs font-semibold ${getApprovalLabelColor(
                        r.סטטוס_אישור_מפקד
                      )}`}
                    >
                      {r.סטטוס_אישור_מפקד}
                    </td>
                    <td className="py-3 pr-3 pl-2 text-xs text-[#0F172A] tabular-nums">
                      {r.מזהה_סלוט_משובץ ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[#15803D]">
                          <CalendarCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {r.מזהה_סלוט_משובץ}
                        </span>
                      ) : (
                        <span className="text-[#64748B]">ממתין לשיבוץ</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Personal Tracking & Referrals */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-[#0F172A]">מעקב והפניות פעילות</h3>
            <InfoTrigger topicId="soldier-tracking" label="הסבר על מועדים ויעדי 14 יום" />
          </div>
          <span className="text-xs text-[#64748B] tabular-nums">
            {myTracking.length} רשומות
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-3 pr-2 font-medium">סטטוס טיפול</th>
                <th className="py-2.5 px-3 font-medium">מועד תור קבוע</th>
                <th className="py-2.5 px-3 font-medium">דחיפות</th>
                <th className="py-2.5 px-3 font-medium">יעד גג 14 יום</th>
                <th className="py-2.5 px-3 font-medium">החזרת ממצאים (48 ש׳)</th>
                <th className="py-2.5 pr-3 pl-2 font-medium">הערה מנהלתית</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {myTracking.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[#64748B]">
                    אין מעקבים או הפניות פעילות עבור {formatIdWithInitials(userId, initialsMap)}.
                  </td>
                </tr>
              ) : (
                myTracking.map((t) => {
                  const sla14 = evaluateDeadline(t.יעד_גג_14_יום);
                  const sla48 = evaluateDeadline(t.יעד_החזרת_ממצאים_48_שעות);
                  return (
                    <tr key={t.מזהה_חייל} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 pl-3 pr-2 font-medium text-[#0F172A]">
                        {treatmentStatusLabel(t.סטטוס_טיפול)}
                      </td>
                      <td className="py-3 px-3 text-xs tabular-nums">
                        {t.מועד_תור_קבוע ? (
                          <span className="font-semibold text-[#1B365D]">
                            {formatHebrewDateTime(t.מועד_תור_קבוע)}
                          </span>
                        ) : (
                          <span className="text-[#64748B]">טרם נקבע</span>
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
                      <td className="py-3 px-3 text-xs tabular-nums">
                        {t.יעד_החזרת_ממצאים_48_שעות ? (
                          <div className="flex items-center gap-1.5 text-[#334155]">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                            <span>
                              {formatHebrewDateTime(t.יעד_החזרת_ממצאים_48_שעות)}
                              {sla48.state !== 'none' ? ` · ${sla48.label}` : ''}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">—</span>
                        )}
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
