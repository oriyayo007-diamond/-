import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 shadow-md"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
      <span>מצב לא מקוון — המערכת מציגה נתונים שמורים במכשיר.</span>
    </div>
  );
}
