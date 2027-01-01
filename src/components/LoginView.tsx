import { useEffect, useState, FormEvent } from 'react';
import { ArrowLeft, ChevronDown, Eye, EyeOff, FlaskConical } from 'lucide-react';
import { BackendConfig, DemoAccount, DemoRoleOptionId } from '../types';
import { DEMO_ACCOUNTS } from '../lib/backend';
import { DEMO_ROLE_OPTIONS } from '../lib/demoStore';
import { buildUnitCode, parseUnitId } from '../lib/unitUtils';
import { useUnitStructure } from '../lib/unitStructure';
import { useViewport } from '../hooks/useViewport';
import { PWAInstallButton } from './PWAInstallButton';
import { InfoTrigger } from './HelpContext';
import { ShareAppButtons } from './ShareAppButtons';

const OPENING_QUOTES: ReadonlyArray<{ text: string; source?: string }> = [
  {
    text: '"ה׳ יִשְׁמָר צֵאתְךָ וּבוֹאֶךָ מֵעַתָּה וְעַד עוֹלָם"',
    source: '(תהילים קכ״א, ח׳)',
  },
  {
    text: 'תדע כל אם כי הפקידה גורל בניה בידי מפקדים הראויים לכך',
  },
];

interface LoginViewProps {
  config: BackendConfig;
  loading: boolean;
  error: string;
  onLogin: (userId: string, pin: string) => Promise<void>;
  onEnterDemo: (roleId: DemoRoleOptionId) => void;
}

export function LoginView({
  config,
  loading,
  error,
  onLogin,
  onEnterDemo,
}: LoginViewProps) {
  const { isMobile, isDesktop } = useViewport();
  const { config: unitCfg, companies, platoons } = useUnitStructure();
  const [userId, setUserId] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [selP, setSelP] = useState('');
  const [selM, setSelM] = useState('');
  const [selRoleSuffix, setSelRoleSuffix] = useState('');
  const [showBuilder, setShowBuilder] = useState(false);
  const [showDemos, setShowDemos] = useState(false);
  const [showDemoPicker, setShowDemoPicker] = useState(false);
  const [selectedDemoRole, setSelectedDemoRole] = useState<DemoRoleOptionId>('medic');
  const [bannerError, setBannerError] = useState(false);
  const [quoteIndex, setQuoteIndex] = useState<number>(() =>
    Math.floor(Math.random() * OPENING_QUOTES.length)
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      setQuoteIndex((prev) => (prev + 1) % OPENING_QUOTES.length);
    }, 10000);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  function applyUnitBuilder(p: string, m: string, suffix: string) {
    setSelP(p);
    setSelM(m);
    setSelRoleSuffix(suffix);
    const built = buildUnitCode(
      unitCfg.singleCompany ? '' : p ? Number(p) : '',
      m ? Number(m) : '',
      suffix,
      unitCfg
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
    setSelP(parsed.company ? String(parsed.company) : '');
    setSelM(parsed.platoon ? String(parsed.platoon) : '');
    setSelRoleSuffix(parsed.suffix || '');
    setUserId(acc.userId);
    setPin(acc.pin);
    setShowDemos(false);
  }

  const unitBuilderFields = (
    <div
      className={`mt-3 grid gap-2.5 ${
        unitCfg.singleCompany ? 'grid-cols-2' : 'grid-cols-3'
      }`}
    >
      {!unitCfg.singleCompany && (
        <div>
          <label htmlFor="selP" className="mb-1 block text-[11px] font-medium text-[#64748B]">
            פלוגה
          </label>
          <select
            id="selP"
            value={selP}
            onChange={(e) => applyUnitBuilder(e.target.value, selM, selRoleSuffix)}
            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A]"
          >
            <option value="">בחר</option>
            {companies.map((p) => (
              <option key={p} value={String(p)}>
                {p}
              </option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label htmlFor="selM" className="mb-1 block text-[11px] font-medium text-[#64748B]">
          מחלקה
        </label>
        <select
          id="selM"
          value={selM}
          onChange={(e) => applyUnitBuilder(selP, e.target.value, selRoleSuffix)}
          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A]"
        >
          <option value="">ללא</option>
          {platoons.map((m) => (
            <option key={m} value={String(m)}>
              {m}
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
          onChange={(e) => applyUnitBuilder(selP, selM, e.target.value)}
          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2 py-2 text-xs font-medium text-[#0F172A]"
        >
          <option value="">חייל</option>
          <option value="MP">MP · מ״פ</option>
          <option value="MM">MM · מ״מ</option>
          <option value="C">C · מפקד כיתה</option>
          <option value="H">H · חופ״ל</option>
          <option value="T">T · משק תורנויות</option>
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
        {/* Brand Visual Area: large emblem on clear topographic sand background */}
        <div
          className={`bg-topo-sand-strong flex flex-col items-center justify-center ${
            isDesktop
              ? 'col-span-6 border-l border-[#E2D9C5] p-6'
              : isMobile
              ? 'border-b border-[#E2D9C5] px-4 py-6'
              : 'border-b border-[#E2D9C5] p-5'
          }`}
        >
          {isMobile || bannerError ? (
            <img
              src="./logo-emblem.png"
              alt="סמל חופלת"
              className="h-36 w-36 rounded-full object-cover shadow-md ring-2 ring-[#6B4E2E]/25"
            />
          ) : (
            <img
              src="./header-banner.jpg"
              alt="סמל חופלת על רקע מפה טופוגרפית"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className={`w-full rounded-xl object-contain ${
                isDesktop ? 'max-h-[260px]' : 'max-h-[160px]'
              }`}
            />
          )}

          {/* Rotating opening quote with true 3s crossfade */}
          <div
            aria-live="polite"
            className="mt-4 grid w-full items-center justify-items-center border-t border-[#6B4E2E]/20 pt-3.5 text-center"
          >
            {OPENING_QUOTES.map((quote, idx) => {
              const isActive = idx === quoteIndex;
              return (
                <blockquote
                  key={quote.text}
                  aria-hidden={!isActive}
                  className={`col-start-1 row-start-1 w-full transition-opacity duration-[3000ms] ease-in-out ${
                    isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
                  }`}
                >
                  <p
                    className={`w-full font-display font-bold leading-snug text-[#6B4E2E] [text-wrap:balance] ${
                      isDesktop
                        ? 'text-[clamp(0.95rem,1.4vw,1.25rem)]'
                        : isMobile
                        ? 'text-[clamp(0.8rem,3.4vw,0.95rem)]'
                        : 'text-[clamp(0.9rem,2vw,1.1rem)]'
                    }`}
                  >
                    {quote.text}
                  </p>
                  {quote.source && (
                    <footer className="mt-1 text-[11px] font-semibold text-[#8B6B46] sm:text-xs">
                      {quote.source}
                    </footer>
                  )}
                </blockquote>
              );
            })}
          </div>
        </div>

        {/* Sign-in Form Column */}
        <section
          className={`flex flex-col justify-between p-5 sm:p-7 ${
            isDesktop ? 'col-span-6' : ''
          }`}
        >
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                כניסה למערכת
              </h1>
              <InfoTrigger topicId="login-unit" label="הסבר על כניסה ומבנה מזהה משתמש" />
            </div>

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
                  autoComplete="off"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] focus:border-[#1B365D]"
                  required
                />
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

            {/* Isolated DEMO Mode Entry alongside standard login */}
            <div className="mt-3.5 rounded-xl border border-[#D7C7A8] bg-[#EFE8D5]/65 p-3">
              <button
                type="button"
                aria-expanded={showDemoPicker}
                onClick={() => setShowDemoPicker((v) => !v)}
                className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border border-[#C9B694] bg-white px-3.5 py-2 text-xs font-semibold text-[#543D22] transition-colors hover:border-[#6B4E2E] hover:bg-[#F7F3E6] sm:text-sm"
              >
                <span className="inline-flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-[#6B4E2E]" aria-hidden="true" />
                  כניסה למצב DEMO (ללא סיסמה)
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#6B4E2E] transition-transform ${
                    showDemoPicker ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {showDemoPicker && (
                <div className="mt-3 space-y-2.5">
                  <div>
                    <label
                      htmlFor="demoRoleSelect"
                      className="mb-1 block text-[11px] font-semibold text-[#543D22]"
                    >
                      בחר תפקיד להדגמה (נתוני דמו מבודדים):
                    </label>
                    <select
                      id="demoRoleSelect"
                      value={selectedDemoRole}
                      onChange={(e) => setSelectedDemoRole(e.target.value as DemoRoleOptionId)}
                      className="w-full rounded-lg border border-[#C9B694] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#6B4E2E]"
                    >
                      {DEMO_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.title} — {opt.subtitle}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnterDemo(selectedDemoRole)}
                    className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#6B4E2E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#543D22] sm:text-sm"
                  >
                    <span>היכנס ל-DEMO כ{DEMO_ROLE_OPTIONS.find((r) => r.id === selectedDemoRole)?.title}</span>
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <p className="text-center text-[11px] text-[#6B4E2E]">
                    ארגז חול מבודד עם אפשרות איפוס · אינו נוגע בנתונים אמיתיים
                  </p>
                </div>
              )}
            </div>

            {/* Collapsible secondary helpers — keeps narrow screens calm and uncluttered */}
            <div className="mt-4 divide-y divide-[#F1F5F9] border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={() => setShowBuilder((v) => !v)}
                className="flex w-full items-center justify-between py-2.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
              >
                <span>
                  {unitCfg.singleCompany
                    ? 'הרכבת מזהה לפי מחלקה ותפקיד'
                    : 'הרכבת מזהה לפי פלוגה / מחלקה'}
                </span>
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

          {/* Single clean footer row + app share links */}
          <div className="mt-4 space-y-2.5 border-t border-[#E2E8F0] pt-3.5 text-xs">
            <div className="flex items-center justify-center gap-2">
              <PWAInstallButton variant="link" />
              <InfoTrigger topicId="install-pwa" label="הסבר על התקנה בנייד ובמחשב" />
            </div>
            <ShareAppButtons />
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
