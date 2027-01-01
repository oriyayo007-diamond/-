import { Building2, Layers, Check } from 'lucide-react';
import { useUnitStructure } from '../lib/unitStructure';

const COUNT_OPTIONS = [1, 2, 3, 4, 5] as const;

export function UnitStructureSection() {
  const { config, updateConfig } = useUnitStructure();

  const exampleIds = config.singleCompany
    ? ['MP', '1MM', '1C', 'H', 'T', '1-04']
    : ['1MP', '11MM', '11C', '1H', '1T', '11-04'];

  return (
    <section className="rounded-xl border border-[#E2D9C5] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#1B365D]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              הגדרת גודל מסגרת ומבנה מזהים
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            מספור גדודים בוטל בכל המערכת. בחר האם המערכת פועלת כפלוגה יחידה (מזהים מצומצמים)
            או עבור מספר פלוגות.
          </p>
        </div>

        {/* Dedicated Single-Company Toggle Button */}
        <button
          type="button"
          aria-pressed={config.singleCompany}
          onClick={() => updateConfig({ singleCompany: !config.singleCompany })}
          className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition-colors ${
            config.singleCompany
              ? 'border-[#1B365D] bg-[#1B365D] text-white shadow-xs'
              : 'border-[#CBD5E1] bg-white text-[#1B365D] hover:border-[#1B365D] hover:bg-[#EEF2F7]'
          }`}
        >
          {config.singleCompany ? (
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>פלוגה יחידה {config.singleCompany ? '(פעיל)' : ''}</span>
        </button>
      </div>

      {/* Controls: Number of Companies + Number of Platoons */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div
          className={`rounded-lg border p-3.5 transition-opacity ${
            config.singleCompany
              ? 'border-[#E2E8F0] bg-[#F8FAFC]/60 opacity-60'
              : 'border-[#E2D9C5] bg-[#F8FAFC]/50'
          }`}
        >
          <p className="text-xs font-semibold text-[#0F172A]">
            מס׳ פלוגות פעילות
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {config.singleCompany
              ? 'כבוי במצב ״פלוגה יחידה״ — ללא ספרת פלוגה במזהה.'
              : 'בחר כמה פלוגות יוצגו במסננים ובהרכבת המזהים.'}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5">
            {COUNT_OPTIONS.map((n) => {
              const selected = !config.singleCompany && config.companyCount === n;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={config.singleCompany}
                  onClick={() => updateConfig({ singleCompany: false, companyCount: n })}
                  className={`h-9 min-w-[38px] rounded-lg border font-mono text-xs font-bold transition-colors disabled:cursor-not-allowed ${
                    selected
                      ? 'border-[#1B365D] bg-[#1B365D] text-white'
                      : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D]'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-lg border border-[#E2D9C5] bg-[#F8FAFC]/50 p-3.5">
          <p className="text-xs font-semibold text-[#0F172A]">
            מס׳ מחלקות בכל פלוגה
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            קובע את אפשרויות בחירת המחלקה בסינונים ובטופס הרכבת המזהה.
          </p>
          <div className="mt-2.5 flex items-center gap-1.5">
            {COUNT_OPTIONS.map((n) => {
              const selected = config.platoonCount === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateConfig({ platoonCount: n })}
                  className={`h-9 min-w-[38px] rounded-lg border font-mono text-xs font-bold transition-colors ${
                    selected
                      ? 'border-[#1B365D] bg-[#1B365D] text-white'
                      : 'border-[#CBD5E1] bg-white text-[#334155] hover:border-[#1B365D]'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Preview of Resulting Compact IDs */}
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]/80 px-3.5 py-2.5 text-xs">
        <span className="font-semibold text-[#475569]">
          דוגמאות מזהים במצב נוכחי (ללא גדודים):
        </span>
        <div className="flex flex-wrap items-center gap-1.5" dir="ltr">
          {exampleIds.map((id) => (
            <code
              key={id}
              className="rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#1B365D]"
            >
              {id}
            </code>
          ))}
        </div>
      </div>
    </section>
  );
}
