import { useState } from 'react';
import { LogOut, RotateCcw, FlaskConical } from 'lucide-react';
import { DemoRoleOptionId } from '../types';
import { DEMO_ROLE_OPTIONS } from '../lib/demoStore';

interface DemoBannerProps {
  currentUserId: string;
  onSwitchRole: (roleId: DemoRoleOptionId) => void;
  onResetDemo: () => void;
  onExitDemo: () => void;
}

export function DemoBanner({
  currentUserId,
  onSwitchRole,
  onResetDemo,
  onExitDemo,
}: DemoBannerProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const currentOptionId =
    DEMO_ROLE_OPTIONS.find((r) => r.userId === currentUserId)?.id || 'medic';

  return (
    <div
      role="region"
      aria-label="שליטה במצב DEMO"
      className="border-b border-[#D7C7A8] bg-[#EFE8D5]"
    >
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2.5 px-4 py-2 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-xs text-[#543D22]">
          <FlaskConical className="h-4 w-4 shrink-0 text-[#6B4E2E]" aria-hidden="true" />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-bold text-[#4A351C]">מצב DEMO · ארגז חול מבודד</span>
            <span className="hidden text-[#6B4E2E] sm:inline">
              נתוני הדגמה בלבד — שינויים אינם נשמרים בשרת האמיתי
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="demoRoleSwitcher"
              className="whitespace-nowrap text-[11px] font-semibold text-[#543D22]"
            >
              החלף תפקיד:
            </label>
            <select
              id="demoRoleSwitcher"
              value={currentOptionId}
              onChange={(e) => onSwitchRole(e.target.value as DemoRoleOptionId)}
              className="rounded-md border border-[#C9B694] bg-white px-2.5 py-1 text-xs font-semibold text-[#1B365D] focus:border-[#1B365D]"
            >
              {DEMO_ROLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.title}
                </option>
              ))}
            </select>
          </div>

          {confirmReset ? (
            <div className="flex items-center gap-1.5 rounded-md border border-[#C9B694] bg-white px-2 py-1 text-[11px]">
              <span className="font-semibold text-[#4A351C]">לאפס נתוני דמו?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  onResetDemo();
                }}
                className="rounded bg-[#6B4E2E] px-2 py-0.5 font-semibold text-white hover:bg-[#543D22]"
              >
                אשר איפוס
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded border border-[#CBD5E1] px-2 py-0.5 font-medium text-[#475569] hover:text-[#0F172A]"
              >
                ביטול
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-md border border-[#C9B694] bg-white px-2.5 py-1 text-xs font-semibold text-[#543D22] transition-colors hover:border-[#6B4E2E] hover:bg-[#F7F3E6]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              איפוס נתוני דמו
            </button>
          )}

          <button
            type="button"
            onClick={onExitDemo}
            className="inline-flex min-h-[30px] items-center gap-1 whitespace-nowrap rounded-md border border-[#1B365D]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            יציאה ממצב DEMO
          </button>
        </div>
      </div>
    </div>
  );
}
