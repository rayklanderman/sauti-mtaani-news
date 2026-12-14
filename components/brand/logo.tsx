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
  <Link href="/" className="group flex min-h-11 items-center gap-2.5" aria-label="Sauti Mtaani News — home">
    <LogoMark className={compact ? "size-9" : "size-9 sm:size-11"} />
    <span className="flex min-w-0 flex-col">
      <span
        className={cn(
          "font-sans font-bold uppercase leading-tight tracking-wide text-white",
          compact ? "text-[15px]" : "text-[17px] sm:text-xl",
        )}
      >
        <span className="whitespace-nowrap">Sauti Mtaani</span>{" "}
        <span className="text-orange">News</span>
      </span>
      {!compact && (
        <span className="mt-0.5 hidden text-xs italic leading-snug text-cream/80 sm:block">
          Governance · Development · Community
        </span>
      )}
    </span>
  </Link>
);
