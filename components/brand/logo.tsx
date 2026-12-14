import Link from "next/link";

import { cn } from "@/lib/utils";

export const LogoMark = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 48 48"
    className={cn("size-10 shrink-0", className)}
    role="img"
    aria-label="[PERSON_NAME] News"
  >
    <rect width="48" height="48" fill="#0A2342" />
    <path d="M16 23a9 9 0 0 1 9 9" fill="none" stroke="#EA580C" strokeWidth="2.6" strokeLinecap="square" />
    <path d="M16 17a15 15 0 0 1 15 15" fill="none" stroke="#EA580C" strokeWidth="2.6" strokeLinecap="square" opacity="0.85" />
    <path d="M16 11a21 21 0 0 1 21 21" fill="none" stroke="#EA580C" strokeWidth="2.6" strokeLinecap="square" opacity="0.55" />
    <circle cx="16" cy="32" r="2.8" fill="#F5F0E8" />
  </svg>
);

export const Wordmark = ({ compact = false }: { compact?: boolean }) => (
  <Link href="/" className="group flex items-center gap-3" aria-label="[PERSON_NAME] News — home">
    <LogoMark className={compact ? "size-9" : "size-10 sm:size-12"} />
    <span className="flex min-w-0 flex-col">
      <span
        className={cn(
          "font-serif font-bold leading-none tracking-[-0.02em] text-navy group-hover:text-navy-800",
          compact ? "text-[22px]" : "text-[25px] sm:text-[30px]",
        )}
      >
        [PERSON_NAME]
      </span>
      <span className="mt-1 flex items-baseline gap-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.4em] text-orange-ink sm:text-[11px]">News</span>
        {!compact && (
          <span className="hidden text-[10px] uppercase tracking-[0.16em] text-ink-muted md:inline">
            Governance · Development · Community
          </span>
        )}
      </span>
    </span>
  </Link>
);
