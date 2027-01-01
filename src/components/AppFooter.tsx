function LicenseBadge({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={label}
      aria-label={label}
      className="inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#334155]"
    >
      <svg
        viewBox="0 0 24 24"
        width="15"
        height="15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0 text-[#1B365D]"
      >
        {children}
      </svg>
      <span>{label}</span>
    </span>
  );
}

export function AppFooter() {
  return (
    <footer className="mt-auto border-t border-[#E2D9C5] bg-[#EFE8D5]/70 px-4 py-4 text-center text-xs text-[#475569] sm:px-6">
      <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-2.5">
        {/* Developer attribution & CC BY-NC-SA 4.0 link */}
        <p className="text-xs text-[#334155]">
          © 2027{' '}
          <span className="font-semibold text-[#0F172A]">פיתוח אפליקציה: </span>
          <a
            href="mailto:ZoharRb@gmail.com"
            dir="ltr"
            className="font-mono font-medium text-[#1B365D] underline-offset-4 hover:underline"
          >
            ZoharRb@gmail.com
          </a>{' '}
          · מופץ תחת רישיון{' '}
          <a
            href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.he"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#1B365D] underline underline-offset-4 hover:text-[#142A4A]"
          >
            CC BY-NC-SA 4.0
          </a>
        </p>

        {/* Standard circular CC BY-NC-SA symbols */}
        <a
          href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.he"
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-wrap items-center justify-center gap-1.5"
          aria-label="תנאי רישיון CC BY-NC-SA 4.0"
        >
          {/* Free Use (CC) */}
          <LicenseBadge label="שימוש חופשי">
            <circle cx="12" cy="12" r="9.5" />
            <text
              x="12"
              y="15.2"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="currentColor"
              stroke="none"
              fontFamily="system-ui, sans-serif"
            >
              CC
            </text>
          </LicenseBadge>

          {/* Attribution (BY) */}
          <LicenseBadge label="ייחוס (BY)">
            <circle cx="12" cy="12" r="9.5" />
            <circle cx="12" cy="8.5" r="1.8" fill="currentColor" stroke="none" />
            <path d="M9.3 12.2a2.7 2.7 0 0 1 5.4 0v2.1h-1.2V17h-3v-2.7H9.3z" fill="currentColor" stroke="none" />
          </LicenseBadge>

          {/* Non-Commercial (NC) */}
          <LicenseBadge label="ללא שימוש מסחרי (NC)">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M12 6.8v10.4" />
            <path d="M14.6 9.3c-.4-1-1.3-1.5-2.6-1.5-1.5 0-2.6.8-2.6 2s1 1.7 2.6 2.1c1.6.4 2.6 1 2.6 2.2s-1.1 2-2.7 2c-1.4 0-2.4-.5-2.8-1.5" />
            <path d="M5.6 5.6l12.8 12.8" />
          </LicenseBadge>

          {/* ShareAlike (SA) */}
          <LicenseBadge label="העברה באותם תנאים (SA)">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M15.8 12a3.8 3.8 0 1 1-1.1-2.7" />
            <path d="M15.8 7.5v2.3h-2.3" />
          </LicenseBadge>
        </a>

        {/* Quiet Form 102 line */}
        <p className="text-[11px] text-[#64748B]">
          בלמ״ס · תיאום מנהלתי בלבד (טופס 102) · ללא שמות מלאים, מ״א או מידע רפואי
        </p>
      </div>
    </footer>
  );
}
