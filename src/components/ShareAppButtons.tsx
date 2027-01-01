import { useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { buildWhatsAppShareUrl } from '../lib/calendarUtils';

interface ShareAppButtonsProps {
  compact?: boolean;
}

function getAppShareUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function ShareAppButtons({ compact = false }: ShareAppButtonsProps) {
  const [copied, setCopied] = useState(false);

  const appUrl = getAppShareUrl();
  const shareMessage = [
    'מערכת תיאום ומעקב חופ״לת (בלמ״ס)',
    'קישור לפתיחה והתקנה בנייד ובמחשב:',
    appUrl,
  ]
    .filter(Boolean)
    .join('\n');

  async function handleCopy() {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = appUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  const baseClass = compact
    ? 'inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors'
    : 'inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:flex-none';

  return (
    <div
      className={
        compact
          ? 'flex items-center gap-1.5'
          : 'flex flex-wrap items-center justify-center gap-2'
      }
      role="group"
      aria-label="שיתוף קישור לאפליקציה"
    >
      <button
        type="button"
        onClick={handleCopy}
        title="העתק קישור לאפליקציה"
        className={`${baseClass} border ${
          copied
            ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
            : 'border-[#CBD5E1] bg-white text-[#1B365D] hover:border-[#1B365D] hover:bg-[#EEF2F7]'
        }`}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{copied ? 'הועתק!' : compact ? 'העתק קישור' : 'העתק קישור לאפליקציה'}</span>
      </button>

      <a
        href={buildWhatsAppShareUrl(shareMessage)}
        target="_blank"
        rel="noopener noreferrer"
        title="שתף קישור לאפליקציה ב-WhatsApp"
        className={`${baseClass} border border-[#15803D]/35 bg-[#F0FDF4] text-[#15803D] hover:border-[#15803D] hover:bg-emerald-100`}
      >
        <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? 'WhatsApp' : 'שלח ב-WhatsApp'}</span>
      </a>
    </div>
  );
}
