import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Authentic Sauti Mtaani mark, reused from the civic platform:
 * rounded orange square, four sound-wave bars and the broadcast dot.
 */
export const LogoMark = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 48 48"
    className={cn("size-10 shrink-0", className)}
    role="img"
    aria-label="Sauti Mtaani News"
  >
    <rect x="1" y="1" width="46" height="46" rx="10" fill="none" stroke="#F97316" strokeWidth="2" />
    <g stroke="#EA580C" strokeWidth="4" strokeLinecap="round">
      <path d="M12 19v10" />
      <path d="M20 13v22" />
      <path d="M28 17v14" />
      <path d="M36 21v6" />
    </g>
    <circle cx="36" cy="9" r="3" fill="#F28C28" />
  </svg>
);

export const Wordmark = ({ compact = false }: { compact?: boolean }) => (
  <Link href="/" className="group flex items-center gap-3" aria-label="Sauti Mtaani News — home">
    <LogoMark className={compact ? "size-9" : "size-10 sm:size-12"} />
    <span className="flex min-w-0 flex-col">
      <span
        className={cn(
          "font-serif font-bold leading-none tracking-[-0.015em] text-navy group-hover:text-navy-800",
          compact ? "text-[20px]" : "text-[23px] sm:text-[27px]",
        )}
      >
        Sauti Mtaani
      </span>
      <span className="mt-1 flex items-baseline gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.42em] text-orange-ink sm:text-[11px]">News</span>
        {!compact && (
          <span className="hidden text-[10px] uppercase tracking-[0.16em] text-ink-muted md:inline">
            Governance · Development · Community
          </span>
        )}
      </span>
    </span>
  </Link>
);
