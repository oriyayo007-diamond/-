import { useState, FormEvent } from 'react';
import { ShieldAlert, ArrowLeft, Server } from 'lucide-react';
import { BackendConfig, DemoAccount } from '../types';
import { DEMO_ACCOUNTS } from '../lib/backend';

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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!userId.trim() || !pin.trim()) return;
    await onLogin(userId.trim(), pin.trim());
  }

  function fillDemo(acc: DemoAccount) {
    setUserId(acc.userId);
    setPin(acc.pin);
  }

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-8 sm:px-6 lg:py-12">
      {/* Balamas / Form 102 Classification Notice */}
      <div className="mb-8 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong className="font-semibold">הנחיית סיווג וסודיות (בלמ״ס): </strong>
          מערכת זו מיועדת לתיאום מנהלתי בלבד (רמת טופס 102). אין להזין שמות מלאים, מספרי אישי, אבחנות, תלונות או ממצאים רפואיים.
        </p>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        {/* Main Sign-in Column */}
        <section className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8 lg:col-span-5">
          <div>
            <p className="mb-2 text-xs font-medium text-[#64748B]">
              תיאום ומעקב · רמת טופס 102
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              כניסה למערכת חופ״ל ופיקוד
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#475569]">
              התחבר באמצעות המזהה האנונימי וקוד הגישה האישי (PIN) לצפייה בתצוגה המותאמת לתפקידך.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="loginId"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  מזהה אנונימי (חייל / מפקד / חופ״ל)
                </label>
                <input
                  id="loginId"
                  type="text"
                  autoComplete="username"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="לדוגמה: P1-04 או CMD-P1"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#1B365D]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="loginPin"
                  className="mb-1.5 block text-sm font-medium text-[#0F172A]"
                >
                  קוד גישה אישי (PIN)
                </label>
                <input
                  id="loginPin"
                  type="password"
                  autoComplete="current-password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1B365D]"
                  required
                />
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
