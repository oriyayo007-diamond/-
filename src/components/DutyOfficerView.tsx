import { useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { BlockedDutyRecord } from '../types';
import { formatHebrewDateTime } from '../lib/dateUtils';
import { formatIdWithInitials, formatUnitLabel, matchesUnitFilter } from '../lib/unitUtils';
import { UnitFilterBar, UnitFilterValue } from './UnitFilterBar';
import { InfoTrigger } from './HelpContext';

interface DutyOfficerViewProps {
  blockedDuties: BlockedDutyRecord[];
  initialsMap?: Record<string, string>;
}

export function DutyOfficerView({ blockedDuties, initialsMap }: DutyOfficerViewProps) {
  const [unitFilter, setUnitFilter] = useState<UnitFilterValue>({
    battalion: '',
    company: '',
    platoon: '',
  });

  const filtered = useMemo(
    () => blockedDuties.filter((row) => matchesUnitFilter(row.מזהה_חייל, unitFilter)),
    [blockedDuties, unitFilter]
  );

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-[#0F172A]">
              תאריכים ושעות חסומים לשיבוץ תורנויות
            </h2>
            <InfoTrigger topicId="duty-blocked" label="הסבר על חסימות תורנויות" />
          </div>
        </div>
        <span className="text-xs text-[#64748B] tabular-nums">
          {filtered.length} חסימות פעילות
        </span>
      </div>

      <div className="mb-4">
        <UnitFilterBar value={unitFilter} onChange={setUnitFilter} />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] border-collapse text-right text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
              <th className="py-2.5 pl-3 pr-2 font-medium">מזהה חייל</th>
              <th className="py-2.5 px-3 font-medium">מסגרת</th>
              <th className="py-2.5 px-3 font-medium">מועד חסום</th>
              <th className="py-2.5 pr-3 pl-2 font-medium">סטטוס</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-sm text-[#64748B]">
                  אין תורים או חלונות זמן חסומים התואמים לסינון הנוכחי.
                </td>
              </tr>
            ) : (
              filtered.map((row, idx) => (
                <tr key={`${row.מזהה_חייל}-${row.מועד_תור_קבוע}-${idx}`} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 pl-3 pr-2 font-mono text-sm font-semibold text-[#0F172A]">
                    {formatIdWithInitials(row.מזהה_חייל, initialsMap)}
                  </td>
                  <td className="py-3 px-3 text-xs text-[#475569]">
                    {formatUnitLabel(row.מזהה_חייל) || '—'}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-[#334155] tabular-nums">
                    {formatHebrewDateTime(row.מועד_תור_קבוע)}
                  </td>
                  <td className="py-3 pr-3 pl-2 text-xs font-semibold text-[#1B365D]">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {row.סטטוס_תורנויות}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
