import { useState } from 'react';
import { Check, Copy, Download, Monitor, Share2, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card' | 'link';
  className?: string;
}

export function PWAInstallButton({
  variant = 'link',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  async function handleAction() {
    if (isInstallable) {
      const ok = await install();
      if (!ok) {
        setShowGuide(false);
      }
      return;
    }
    setShowGuide(true);
  }

  async function handleCopyInstallLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  }

  const buttonClasses =
    variant === 'header'
      ? 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#F8FAFC]'
      : variant === 'card'
      ? 'inline-flex min-h-[42px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#1B365D] bg-[#F8FAFC] px-4 py-2 text-sm font-semibold text-[#1B365D] transition-colors hover:bg-[#1B365D] hover:text-white'
      : 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#1B365D] underline-offset-4 hover:underline';

  const label = isInstallable
    ? variant === 'card'
      ? 'התקן אפליקציה במחשב או בנייד'
      : 'התקן'
    : variant === 'card'
    ? 'קישור והוראות התקנה במחשב ונייד'
    : 'התקנה במחשב ונייד';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleAction()}
        className={`${buttonClasses} ${className}`}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 text-right shadow-xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="./logo-emblem.png"
                  alt="סמל חופלת"
                  className="h-14 w-14 shrink-0 rounded-full object-cover shadow-xs"
                />
                <div>
                  <h3
                    id="pwa-install-title"
                    className="text-base font-bold text-[#0F172A]"
                  >
                    התקנת אפליקציית חופ״לת
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    גישה מהירה מהמסך הראשי בנייד ובמחשב
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="סגור"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs leading-relaxed text-[#334155]">
              {/* iOS */}
              <div
                className={`rounded-lg border p-3 ${
                  isIOS
                    ? 'border-[#1B365D] bg-[#F8FAFC]'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <Share2 className="h-3.5 w-3.5 text-[#1B365D]" aria-hidden="true" />
                  אייפון / אייפד (Safari)
                </p>
                <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[#475569]">
                  <li>לחץ על כפתור השיתוף (Share) בסרגל Safari.</li>
                  <li>בחר באפשרות <strong>״הוסף למסך הבית״</strong>.</li>
                  <li>אשר עם <strong>״הוסף״</strong> — האייקון יופיע בנייד.</li>
                </ol>
              </div>

              {/* Android */}
              <div
                className={`rounded-lg border p-3 ${
                  isAndroid
                    ? 'border-[#1B365D] bg-[#F8FAFC]'
                    : 'border-[#E2E8F0] bg-white'
                }`}
              >
                <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <Smartphone className="h-3.5 w-3.5 text-[#1B365D]" aria-hidden="true" />
                  אנדרואיד (Chrome)
                </p>
                <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[#475569]">
                  <li>לחץ על תפריט שלוש הנקודות (⋮) למעלה.</li>
                  <li>בחר <strong>״התקן אפליקציה״</strong> או <strong>״הוסף למסך הבית״</strong>.</li>
                </ol>
              </div>

              {/* Desktop */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <Monitor className="h-3.5 w-3.5 text-[#1B365D]" aria-hidden="true" />
                  מחשב (Chrome / Edge)
                </p>
                <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[#475569]">
                  <li>לחץ על סמל ההתקנה (⊕ / מסך עם חץ) בשורת הכתובת.</li>
                  <li>או פתח תפריט הדפדפן ← <strong>״שמירה ושיתוף״ / ״התקן את חופ״לת״</strong>.</li>
                </ol>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4">
              <button
                type="button"
                onClick={() => void handleCopyInstallLink()}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1B365D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A]"
              >
                {copiedUrl ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copiedUrl ? 'קישור האפליקציה הועתק' : 'העתק קישור להתקנה ושליחה'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
              >
                סגור
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
