import { useState, useMemo, FormEvent } from 'react';
import { ShieldAlert, ArrowLeft, Server, Eye, EyeOff } from 'lucide-react';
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
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [selG, setSelG] = useState('');
  const [selP, setSelP] = useState('');
  const [selM, setSelM] = useState('');
  const [selRoleSuffix, setSelRoleSuffix] = useState('');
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
  }

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6 lg:py-8">
      {/* Topographic Brand Header Banner */}
      <section className="mb-6 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F7F3E6]">
        {!bannerError ? (
          <div className="relative flex w-full items-center justify-center">
            <img
              src="./header-banner.jpg"
              alt="סמל חופלת על רקע מפה טופוגרפית"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="max-h-[220px] w-full object-contain sm:max-h-[260px]"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 py-8">
            <img
              src="./logo-emblem.png"
              alt="סמל חופלת"
              className="h-24 w-24 rounded-full object-cover"
            />
            <span className="font-display text-2xl font-bold text-[#6E1D23]">חופלת</span>
          </div>
        )}
      </section>

      {/* Balamas / Form 102 Classification Notice */}
      <div className="mb-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong className="font-semibold">הנחיית סיווג וסודיות (בלמ״ס): </strong>
          מערכת זו מיועדת לתיאום מנהלתי בלבד (רמת טופס 102). אין להזין שמות מלאים, מספרי אישי, אבחנות, תלונות או ממצאים רפואיים.
        </p>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Main Sign-in Column */}
        <section className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8 lg:col-span-5">
          <div>
            <div className="mb-3 flex items-center gap-3">
              <img
                src="./logo-emblem.png"
                alt="סמל חופלת לנייד"
                className="h-11 w-11 shrink-0 rounded-full object-cover md:hidden"
              />
              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  G#P#M# · גדוד 1–3, פלוגה 1–5, מחלקה 1–5
                </p>
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
                  כניסה למערכת חופ״לת
                </h1>
              </div>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-[#475569]">
              הזן מזהה אנונימי (<span className="font-mono font-medium text-[#0F172A]">G#P#M#</span>, <span className="font-mono font-medium text-[#0F172A]">MEDIC-01..10</span> או <span className="font-mono font-medium text-[#0F172A]">Chief Hopelet</span>) וסיסמת גישה (PIN).
            </p>

            {/* Quick Unit Builder */}
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="loginId"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  מזהה בעל תפקיד / חייל (G#P#M#)
                </label>
                <input
                  id="loginId"
                  type="text"
                  autoComplete="username"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="Chief Hopelet · MEDIC-01..10 · G1P1M1-04"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#1B365D]"
                  required
                />
                {userId.trim() && (
                  <p
                    className={`mt-1.5 text-xs ${
                      parsedId.isValid ||
                      /^chief[\s_-]?hopelet$/i.test(userId.trim()) ||
                      /^medic-(0?[1-9]|10)$/i.test(userId.trim())
                        ? 'text-[#15803D]'
                        : 'text-[#64748B]'
                    }`}
                  >
                    {/^chief[\s_-]?hopelet$/i.test(userId.trim())
                      ? 'אדמין ראשי · הרשאות מלאות וניהול סיסמאות'
                      : /^medic-(0?[1-9]|10)$/i.test(userId.trim())
                      ? 'חשבון חופ״ל · כלל המסגרת המוקצית'
                      : parsedId.isValid
                      ? `${parsedLabel}${parsedId.suffix ? ` · ${getRoleSuffixLabel(parsedId.suffix)}` : ''}`
                      : 'תבנית: Chief Hopelet / MEDIC-01..10 / G[1-3]P[1-5]M[1-5]'}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="loginPin"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  סיסמה / קוד גישה אישי (PIN)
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
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#B91C1C]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1B365D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#142A4A] disabled:opacity-60"
              >
                <span>{loading ? 'מתחבר...' : 'התחבר למערכת'}</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <PWAInstallButton variant="card" />
            </form>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
            <span className="truncate">
              מקור נתונים:{' '}
              <strong className="font-medium text-[#0F172A]">
                {config.mode === 'live' ? 'Google Apps Script (חי)' : 'מאגר מקומי בדפדפן'}
              </strong>
            </span>
            <button
              type="button"
              onClick={onOpenIntegration}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-medium text-[#1B365D] underline-offset-4 hover:underline"
            >
              <Server className="h-3.5 w-3.5" aria-hidden="true" />
              הגדרות חיבור ו-Webhook
            </button>
          </div>
        </section>

        {/* Quick Roles Reference / Overview Column */}
        <section className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8 lg:col-span-7">
          <div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              {config.mode === 'live'
                ? 'מבנה התפקידים וההרשאות'
                : 'חשבונות גישה לבדיקה מהירה (מצב מקומי)'}
            </h2>
            <p className="mt-1.5 text-sm text-[#475569]">
              {config.mode === 'live'
                ? 'כל משתמש מקבל תצוגה מסוננת בהתאם לתפקידו בהגדרות הגיליון (Google Sheets).'
                : 'בחר תפקיד למילוי אוטומטי של מזהה אנונימי ו-PIN לבדיקת כל התצוגות, או התחבר ל-SCRIPT_URL האישי שלך.'}
            </p>

            <div className="mt-5 divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {DEMO_ACCOUNTS.map((acc) => (
                <div
                  key={acc.userId}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-[#0F172A]">{acc.label}</span>
                      {config.mode === 'local' && (
                        <>
                          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                          <span className="font-mono text-xs text-[#475569] tabular-nums">
                            {acc.userId}
                          </span>
                          <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                          <span className="font-mono text-xs text-[#64748B] tabular-nums">
                            PIN {acc.pin}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">{acc.scopeNote}</p>
                  </div>

                  {config.mode === 'local' && (
                    <button
                      type="button"
                      onClick={() => fillDemo(acc)}
                      className="shrink-0 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#F8FAFC]"
                    >
                      מלא פרטים
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 pt-2 text-xs text-[#475569] sm:grid-cols-3">
            <div>
              <p className="font-semibold text-[#0F172A]">סף 14 יום</p>
              <p className="mt-0.5 leading-relaxed">
                הפניה ללא מועד קבוע מחושבת אוטומטית ליעד גג של 14 יום.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#0F172A]">החזרת ממצאים 48 ש׳</p>
              <p className="mt-0.5 leading-relaxed">
                תור קבוע נועל את המועד ומתזמן תזכורת ממצאים 48 שעות לאחר הבדיקה.
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#0F172A]">חיבור דו-כיווני</p>
              <p className="mt-0.5 leading-relaxed">
                מוכן לפריסה ב-GitHub Pages, חיבור Apps Script ו-WhatsApp Webhook.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
