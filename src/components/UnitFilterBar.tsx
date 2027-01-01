import { useUnitStructure } from '../lib/unitStructure';

export interface UnitFilterValue {
  battalion?: string;
  company: string;
  platoon: string;
}

interface UnitFilterBarProps {
  value: UnitFilterValue;
  onChange: (next: UnitFilterValue) => void;
}

export function UnitFilterBar({ value, onChange }: UnitFilterBarProps) {
  const { config, companies, platoons } = useUnitStructure();
  const hasFilter = Boolean(value.company || value.platoon);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!config.singleCompany && (
        <select
          aria-label="סינון לפי פלוגה"
          value={value.company}
          onChange={(e) => onChange({ ...value, battalion: '', company: e.target.value })}
          className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#1B365D]"
        >
          <option value="">כל הפלוגות</option>
          {companies.map((p) => (
            <option key={p} value={String(p)}>
              פלוגה {p}
            </option>
          ))}
        </select>
      )}

      <select
        aria-label="סינון לפי מחלקה"
        value={value.platoon}
        onChange={(e) => onChange({ ...value, battalion: '', platoon: e.target.value })}
        className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#1B365D]"
      >
        <option value="">כל המחלקות</option>
        {platoons.map((m) => (
          <option key={m} value={String(m)}>
            מחלקה {m}
          </option>
        ))}
      </select>

      {hasFilter && (
        <button
          type="button"
          onClick={() => onChange({ battalion: '', company: '', platoon: '' })}
          className="whitespace-nowrap px-2 py-1.5 text-xs font-medium text-[#1B365D] underline-offset-4 hover:underline"
        >
          נקה סינון
        </button>
      )}
    </div>
  );
}
