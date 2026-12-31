import { BATTALIONS, COMPANIES, PLATOONS } from '../lib/unitUtils';

export interface UnitFilterValue {
  battalion: string;
  company: string;
  platoon: string;
}

interface UnitFilterBarProps {
  value: UnitFilterValue;
  onChange: (next: UnitFilterValue) => void;
}

export function UnitFilterBar({ value, onChange }: UnitFilterBarProps) {
  const hasFilter = Boolean(value.battalion || value.company || value.platoon);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="סינון לפי גדוד"
        value={value.battalion}
        onChange={(e) => onChange({ ...value, battalion: e.target.value })}
        className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#1B365D]"
      >
        <option value="">כל הגדודים (1–3)</option>
        {BATTALIONS.map((g) => (
          <option key={g} value={String(g)}>
            גדוד {g} (G{g})
          </option>
        ))}
      </select>

      <select
        aria-label="סינון לפי פלוגה"
        value={value.company}
        onChange={(e) => onChange({ ...value, company: e.target.value })}
        className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#1B365D]"
      >
        <option value="">כל הפלוגות (1–5)</option>
        {COMPANIES.map((p) => (
          <option key={p} value={String(p)}>
            פלוגה {p} (P{p})
          </option>
        ))}
      </select>

      <select
        aria-label="סינון לפי מחלקה"
        value={value.platoon}
        onChange={(e) => onChange({ ...value, platoon: e.target.value })}
        className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-medium text-[#0F172A] focus:border-[#1B365D]"
      >
        <option value="">כל המחלקות (1–5)</option>
        {PLATOONS.map((m) => (
          <option key={m} value={String(m)}>
            מחלקה {m} (M{m})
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
