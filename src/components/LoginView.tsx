import { useState, useMemo, FormEvent } from 'react';
import { ArrowLeft, ChevronDown, Eye, EyeOff, Server } from 'lucide-react';
import { BackendConfig, DemoAccount } from '../types';
import { DEMO_ACCOUNTS } from '../lib/backend';
import {
  BATTALIONS,
  COMPANIES,
  PLATOONS,
  buildUnitCode,
  formatUnitLabel,
  getRoleSuffixLabel,
  parseUnitId,
} from '../lib/unitUtils';
import { useViewport } from '../hooks/useViewport';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  config: BackendConfig;
  loading: boolean;
  error: string;
  onLogin: (userId: string, pin: string) => Promise<void>;
  onOpenIntegration: () => void;
}

export function LoginView({
  config,
  loading,
  error,
  onLogin,
  onOpenIntegration,
}: LoginViewProps) {
  const { isMobile, isDesktop } = useViewport();
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [selG, setSelG] = useState('');
  const [selP, setSelP] = useState('');
  const [selM, setSelM] = useState('');
  const [selRoleSuffix, setSelRoleSuffix] = useState('');
  const [showBuilder, setShowBuilder] = useState(false);
  const [showDemos, setShowDemos] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  const parsedId = useMemo(() => parseUnitId(userId), [userId]);
  const parsedLabel = useMemo(() => formatUnitLabel(userId), [userId]);

  function applyUnitBuilder(g: string, p: string, m: string, suffix: string) {
    setSelG(g);
    setSelP(p);
    setSelM(m);
    setSelRoleSuffix(suffix);
    const built = buildUnitCode(
      g ? Number(g) : '',
      p ? Number(p) : '',
      m ? Number(m) : '',
      suffix
    );
    if (built) setUserId(built);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!userId.trim() || !pin.trim()) return;
    await onLogin(userId.trim(), pin.trim());
  }

  function fillDemo(acc: DemoAccount) {
    const parsed = parseUnitId(acc.userId);
    setSelG(parsed.battalion ? String(parsed.battalion) : '');
    setSelP(parsed.company ? String(parsed.company) : '');
    setSelM(parsed.platoon ? String(parsed.platoon) : '');
    setSelRoleSuffix(parsed.suffix || '');
    setUserId(acc.userId);
    setPin(acc.pin);
    setShowDemos(false);
  }

  const unitBuilderFields = (
    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <div>
        <label htmlFor="selG" className="mb-1 block text-[11px] font-medium text-[#64748B]">
          גדוד
        </label>
        <select
          id="selG"
          value={selG}
          onChange={(e) => applyUnitBuilder(e.target.value, selP, selM, selRoleSuffix)}
          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A]"
        >
          <option value="">בחר</option>
          {BATTALIONS.map((g) => (
            <option key={g} value={String(g)}>
              G{g}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="selP" className="mb-1 block text-[11px] font-medium text-[#64748B]">
          פלוגה
        </label>
        <select
          id="selP"
          value={selP}
          onChange={(e) => applyUnitBuilder(selG, e.target.value, selM, selRoleSuffix)}
          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A]"
        >
          <option value="">ללא</option>
          {COMPANIES.map((p) => (
            <option key={p} value={String(p)}>
              P{p}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="selM" className="mb-1 block text-[11px] font-medium text-[#64748B]">
          מחלקה
        </label>
        <select
          id="selM"
          value={selM}
          onChange={(e) => applyUnitBuilder(selG, selP, e.target.value, selRoleSuffix)}
          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A]"
        >
          <option value="">ללא</option>
          {PLATOONS.map((m) => (
            <option key={m} value={String(m)}>
              M{m}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="selRole" className="mb-1 block text-[11px] font-medium text-[#64748B]">
          תפקיד
        </label>
        <select
          id="selRole"
          value={selRoleSuffix}
          onChange={(e) => applyUnitBuilder(selG, selP, selM, e.target.value)}
          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A]"
        >
          <option value="">חייל</option>
          <option value="CMD">CMD</option>
          <option value="MM">MM</option>
          <option value="MP">MP</option>
          <option value="MEDIC">MEDIC</option>
          <option value="DUTY">DUTY</option>
        </select>
      </div>
    </div>
  );

  const demoAccountsList = (
    <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
      {DEMO_ACCOUNTS.map((acc) => (
        <div
          key={acc.userId}
          className="flex items-center justify-between gap-3 py-2.5"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-xs sm:text-sm">
              <span className="font-semibold text-[#0F172A]">{acc.label}</span>
              {config.mode === 'local' && (
                <>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span className="font-mono text-xs text-[#475569] tabular-nums">
                    {acc.userId}
                  </span>
                  <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                  <span className="font-mono text-xs text-[#64748B] tabular-nums">
                    {acc.pin}
                  </span>
                </>
              )}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[#64748B]">{acc.scopeNote}</p>
          </div>
          {config.mode === 'local' && (
            <button
              type="button"
              onClick={() => fillDemo(acc)}
              className="shrink-0 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#F8FAFC]"
            >
              בחר
            </button>
          )}
        </div>
      ))}
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col items-center px-4 py-5 sm:px-6 sm:py-8 lg:py-10">
      {/* Unified calm sign-in layout adapting cleanly to mobile, tablet, and desktop */}
      <div
        className={`w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white ${
          isDesktop ? 'grid grid-cols-12' : 'max-w-[520px]'
        }`}
      >
        {/* Brand Visual Area: compact circular emblem on mobile, refined banner on tablet/desktop */}
        <div
          className={`flex flex-col items-center justify-center bg-[#F7F3E6] ${
            isDesktop
              ? 'col-span-6 border-l border-[#E2E8F0] p-6'
              : isMobile
              ? 'border-b border-[#E2E8F0] px-4 py-5'
              : 'border-b border-[#E2E8F0] p-5'
          }`}
        >
          {isMobile || bannerError ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <img
                src="./logo-emblem.png"
                alt="סמל חופלת"
                className="h-20 w-20 rounded-full object-cover"
              />
              <span className="font-display text-lg font-bold text-[#1B365D]">חופ״לת</span>
            </div>
          ) : (
            <img
              src="./header-banner.jpg"
              alt="סמל חופלת על רקע מפה טופוגרפית"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className={`w-full object-contain ${
                isDesktop ? 'max-h-[340px]' : 'max-h-[180px]'
              }`}
            />
          )}
        </div>

        {/* Sign-in Form Column */}
        <section
          className={`flex flex-col justify-between p-5 sm:p-7 ${
            isDesktop ? 'col-span-6' : ''
          }`}
        >
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
              כניסה למערכת
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B] sm:text-sm">
              הזן מזהה אנונימי וסיסמה (PIN)
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="loginId"
                  className="mb-1.5 block text-xs font-medium text-[#0F172A] sm:text-sm"
                >
                  מזהה משתמש
                </label>
                <input
                  id="loginId"
                  type="text"
                  autoComplete="username"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="G1P1M1-04 · MEDIC-01 · Chief Hopelet"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#1B365D]"
                  required
                />
                {userId.trim() && (
                  <p
                    className={`mt-1 text-xs ${
                      parsedId.isValid ||
                      /^chief[\s_-]?hopelet$/i.test(userId.trim()) ||
                      /^medic-(0?[1-9]|10)$/i.test(userId.trim())
                        ? 'text-[#15803D]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {/^chief[\s_-]?hopelet$/i.test(userId.trim())
                      ? 'אדמין ראשי'
                      : /^medic-(0?[1-9]|10)$/i.test(userId.trim())
                      ? 'חשבון חופ״ל'
                      : parsedId.isValid
                      ? `${parsedLabel}${parsedId.suffix ? ` · ${getRoleSuffixLabel(parsedId.suffix)}` : ''}`
                      : 'תבנית: G[1-3]P[1-5]M[1-5] / MEDIC-01..10'}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="loginPin"
                  className="mb-1.5 block text-xs font-medium text-[#0F172A] sm:text-sm"
                >
                  סיסמה (PIN)
                </label>
                <div className="relative">
                  <input
                    id="loginPin"
                    type={showPin ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="••••"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 pl-10 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1B365D]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    aria-label={showPin ? 'הסתר סיסמה' : 'הצג סיסמה'}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A]"
                  >
                    {showPin ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1B365D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-60"
              >
                <span>{loading ? 'מתחבר...' : 'התחבר'}</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            {/* Collapsible secondary helpers — keeps narrow screens calm and uncluttered */}
            <div className="mt-4 divide-y divide-[#F1F5F9] border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={() => setShowBuilder((v) => !v)}
                className="flex w-full items-center justify-between py-2.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
              >
                <span>הרכבת מזהה לפי גדוד / פלוגה / מחלקה</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showBuilder ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
              {showBuilder && <div className="pb-3">{unitBuilderFields}</div>}

              {config.mode === 'local' && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDemos((v) => !v)}
                    className="flex w-full items-center justify-between py-2.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
                  >
                    <span>חשבונות גישה לבדיקה מהירה</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${showDemos ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {showDemos && <div className="pb-2">{demoAccountsList}</div>}
                </>
              )}
            </div>
          </div>

          {/* Single clean footer row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3.5 text-xs">
            <PWAInstallButton variant="link" />
            <button
              type="button"
              onClick={onOpenIntegration}
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#64748B] hover:text-[#1B365D]"
            >
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              {config.mode === 'live' ? 'חיבור חי' : 'הגדרות שרת'}
            </button>
          </div>
        </section>
      </div>

      {/* Quiet single-line classification caption */}
      <p className="mt-4 text-center text-[11px] text-[#64748B]">
        בלמ״ס · תיאום מנהלתי בלבד (טופס 102) · ללא שמות מלאים, מ״א או מידע רפואי
      </p>
    </div>
  );
}
