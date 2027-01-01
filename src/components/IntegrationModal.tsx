import { FormEvent, useState } from 'react';
import { Check, Copy, Eye, EyeOff, Lock, RotateCcw, X } from 'lucide-react';
import { BackendConfig, WebhookEvent } from '../types';
import {
  API_JS_SNIPPET,
  CODE_GS_REFERENCE,
  GITHUB_ACTIONS_YAML,
  WEBHOOK_INBOUND_APPROVE,
  WEBHOOK_INBOUND_SUBMIT,
  WEBHOOK_OUTBOUND_SAMPLE,
} from '../lib/templates';
import { formatHebrewDateTime } from '../lib/dateUtils';
import { isAllowedScriptUrl, logSecurityEvent } from '../lib/security';
import { DEFAULT_APPS_SCRIPT_DEPLOYMENT } from '../lib/backend';
import { InfoTrigger } from './HelpContext';

interface IntegrationModalProps {
  config: BackendConfig;
  webhookLog: WebhookEvent[];
  requiredPin: string;
  adminId?: string;
  onSaveConfig: (next: BackendConfig) => void;
  onResetLocal: () => void;
  onClose: () => void;
}

type ModalTab = 'connection' | 'webhook' | 'github';

function CopyBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[#E2E8F0]">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
        <span className="text-xs font-medium text-[#0F172A]">{title}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#1B365D] hover:underline"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copied ? 'הועתק' : 'העתק'}
        </button>
      </div>
      <pre
        dir="ltr"
        className="max-h-56 overflow-auto bg-[#0F172A] p-3 text-left font-mono text-[11px] leading-relaxed text-slate-100"
      >
        {code}
      </pre>
    </div>
  );
}

function constantTimeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function IntegrationModal({
  config,
  webhookLog,
  requiredPin,
  adminId = 'admin',
  onSaveConfig,
  onResetLocal,
  onClose,
}: IntegrationModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  const [tab, setTab] = useState<ModalTab>('connection');
  const [mode, setMode] = useState<'local' | 'live'>(config.mode);
  const [scriptUrl, setScriptUrl] = useState(
    config.scriptUrl || DEFAULT_APPS_SCRIPT_DEPLOYMENT.scriptUrl
  );
  const [error, setError] = useState('');

  function handleUnlock(e: FormEvent) {
    e.preventDefault();
    setUnlockError('');
    if (lockedUntil > Date.now()) {
      const secs = Math.ceil((lockedUntil - Date.now()) / 1000);
      setUnlockError(`יותר מדי ניסיונות כושלים. נסה שוב בעוד ${secs} שניות.`);
      return;
    }
    const candidate = unlockInput.trim();
    if (!candidate || !constantTimeEqual(candidate, requiredPin.trim())) {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      setUnlockInput('');
      if (nextFails >= 5) {
        setLockedUntil(Date.now() + 60 * 1000);
        logSecurityEvent(
          'LOGIN_LOCKED',
          adminId,
          'נעילת פתיחת חיבור שרת ו-Webhook ל-60 שניות לאחר 5 כשלים',
          'critical'
        );
        setUnlockError('יותר מדי ניסיונות כושלים. הגישה ננעלה ל-60 שניות.');
        return;
      }
      logSecurityEvent(
        'ACCESS_DENIED',
        adminId,
        `ניסיון כושל לפתיחת נעילת חיבור שרת ו-Webhook (${nextFails}/5)`,
        nextFails >= 3 ? 'critical' : 'warning'
      );
      setUnlockError('סיסמת הכניסה שגויה.');
      return;
    }
    setFailedAttempts(0);
    setLockedUntil(0);
    setUnlockInput('');
    setUnlocked(true);
  }

  function handleSave() {
    setError('');
    if (mode === 'live' && !isAllowedScriptUrl(scriptUrl)) {
      setError(
        'יש להזין כתובת Google Apps Script מאושרת בלבד (https://script.google.com/macros/s/.../exec).'
      );
      return;
    }
    onSaveConfig({ mode, scriptUrl: scriptUrl.trim() });
    onClose();
  }

  if (!unlocked) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="integration-lock-title"
      >
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#1B365D]" aria-hidden="true" />
              <h2
                id="integration-lock-title"
                className="text-base font-semibold text-[#0F172A]"
              >
                חיבור שרת ו-Webhook
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="סגור חלון"
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4 p-5">
            <p className="text-xs leading-relaxed text-[#475569]">
              אזור זה נעול. נא להזין את סיסמת הכניסה כדי לצפות או לשנות את הגדרות השרת.
            </p>

            <div>
              <label
                htmlFor="serverUnlockPin"
                className="mb-1.5 block text-xs font-medium text-[#0F172A]"
              >
                סיסמת כניסה
              </label>
              <div className="relative">
                <input
                  id="serverUnlockPin"
                  type={showPin ? 'text' : 'password'}
                  value={unlockInput}
                  onChange={(e) => setUnlockInput(e.target.value)}
                  autoComplete="off"
                  autoFocus
                  required
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2.5 pr-3.5 pl-10 font-mono text-sm text-[#0F172A] focus:border-[#1B365D]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'הסתר סיסמה' : 'הצג סיסמה'}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPin ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {unlockError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#B91C1C]"
              >
                {unlockError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
            >
              ביטול
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#142A4A]"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              פתח נעילה
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="integration-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <div className="flex min-w-0 items-center gap-2">
            <h2 id="integration-title" className="truncate text-lg font-semibold text-[#0F172A]">
              חיבור Google Apps Script, WhatsApp Webhook ו-GitHub Pages
            </h2>
            <InfoTrigger topicId="admin-server" label="הסבר על חיבור שרת ו-Webhook" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חלון"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="border-b border-[#E2E8F0] px-5 py-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#E2E8F0]/70 p-1">
            {(
              [
                { id: 'connection', label: 'חיבור Backend (SCRIPT_URL)' },
                { id: 'webhook', label: 'WhatsApp Webhook' },
                { id: 'github', label: 'GitHub Pages ו-Code.gs' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === item.id
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {tab === 'connection' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode('local')}
                  className={`rounded-lg border p-4 text-right transition-colors ${
                    mode === 'local'
                      ? 'border-[#1B365D] bg-[#F8FAFC]'
                      : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#0F172A]">מצב מקומי בדפדפן</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    מאגר localStorage עצמאי לבדיקת כל התפקידים, אישורי מפקדים, יומן סלוטים ויומן Webhook.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('live')}
                  className={`rounded-lg border p-4 text-right transition-colors ${
                    mode === 'live'
                      ? 'border-[#1B365D] bg-[#F8FAFC]'
                      : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#0F172A]">
                    חיבור חי ל-Google Apps Script
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    שליחת POST עם text/plain למניעת CORS אל כתובת ה-Web App שנפרסה מ-Code.gs.
                  </p>
                </button>
              </div>

              {mode === 'live' && (
                <div>
                  <label htmlFor="scriptUrl" className="mb-1.5 block text-sm font-medium text-[#0F172A]">
                    כתובת SCRIPT_URL (Web App Exec URL)
                  </label>
                  <input
                    id="scriptUrl"
                    dir="ltr"
                    type="url"
                    value={scriptUrl}
                    onChange={(e) => setScriptUrl(e.target.value)}
                    placeholder={DEFAULT_APPS_SCRIPT_DEPLOYMENT.scriptUrl}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-left font-mono text-xs text-[#0F172A] focus:border-[#1B365D]"
                  />
                  <div className="mt-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A]">
                        פריסת Sheets פעילה: {DEFAULT_APPS_SCRIPT_DEPLOYMENT.version}
                      </span>
                      <span dir="ltr" className="font-mono text-[#64748B]">
                        {DEFAULT_APPS_SCRIPT_DEPLOYMENT.deployedAt}
                      </span>
                    </div>
                    <div className="mt-1 truncate font-mono text-[10px] text-[#64748B]" dir="ltr">
                      ID: {DEFAULT_APPS_SCRIPT_DEPLOYMENT.deploymentId}
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
                  {error}
                </p>
              )}

              {mode === 'local' && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569]">
                  <span>לאיפוס הבקשות, הסלוטים והמעקבים המקומיים לברירת המחדל:</span>
                  <button
                    type="button"
                    onClick={onResetLocal}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#0F172A] hover:border-[#1B365D]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    איפוס נתונים מקומיים
                  </button>
                </div>
              )}

              <CopyBlock title="api.js — קריאת Backend ללא CORS" code={API_JS_SNIPPET} />
            </div>
          )}

          {tab === 'webhook' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#475569]">
                שכבת ה-WhatsApp (למשל Make / n8n / בוט מקומי) ממירה מספרי טלפון למזהה אנונימי מול קובץ מיפוי מוצפן מקומי — כך שאף פרט מזהה או רפואי אינו עובר לגיליון.
              </p>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <CopyBlock title="זרימה נכנסת — פתיחת בקשה" code={WEBHOOK_INBOUND_SUBMIT} />
                <CopyBlock title="זרימה נכנסת — אישור מפקד" code={WEBHOOK_INBOUND_APPROVE} />
              </div>

              <CopyBlock title="זרימה יוצאת — הודעת Webhook אחידה" code={WEBHOOK_OUTBOUND_SAMPLE} />

              <div className="border-t border-[#E2E8F0] pt-4">
                <div className="mb-2 flex items-baseline justify-between">
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    יומן אירועי Webhook יוצאים (מקומי)
                  </h3>
                  <span className="text-xs text-[#64748B] tabular-nums">
                    {webhookLog.length} אירועים
                  </span>
                </div>
                <div className="max-h-52 divide-y divide-[#F1F5F9] overflow-y-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs">
                  {webhookLog.length === 0 ? (
                    <p className="py-4 text-center text-[#64748B]">אין אירועים רשומים.</p>
                  ) : (
                    webhookLog.map((ev) => (
                      <div key={ev.id} className="py-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                          <span className="font-mono font-semibold text-[#1B365D]">
                            {ev.type}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{ev.targetId || ev.targetRole}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatHebrewDateTime(ev.timestamp)}</span>
                        </div>
                        <p className="mt-1 text-[#0F172A]">{ev.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'github' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#475569]">
                הפרויקט מוגדר עם <code className="font-mono text-[#0F172A]">base: &apos;./&apos;</code> ב-Vite וקובץ workflow מוכן בנתיב{' '}
                <code className="font-mono text-[#0F172A]">.github/workflows/deploy.yml</code> כך שדחיפה ל-main מפרסמת אוטומטית את תיקיית <code className="font-mono text-[#0F172A]">dist</code> אל GitHub Pages.
              </p>

              <CopyBlock
                title=".github/workflows/deploy.yml"
                code={GITHUB_ACTIONS_YAML}
              />

              <CopyBlock
                title="Code.gs — שלד Google Apps Script תואם"
                code={CODE_GS_REFERENCE}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
          >
            ביטול
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-[#1B365D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#142A4A]"
          >
            שמור הגדרות
          </button>
        </div>
      </div>
    </div>
  );
}
