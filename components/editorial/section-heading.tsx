import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";

export function SectionHeading({
  title,
  href,
  description,
  label,
  className,
  dark = false,
}: {
  title: string;
  href?: string;
  description?: string;
  label?: string;
  className?: string;
  dark?: boolean;
}) {
  return (
    <div className={cn("flex items-end justify-between gap-4 border-t-2 pt-3", dark ? "border-orange" : "border-navy", className)}>
      <div>
        {label && <p className={dark ? "text-[10px] font-bold uppercase tracking-[0.16em] text-orange" : "kicker"}>{label}</p>}
        <h2 className={cn("font-serif text-[26px] leading-none font-semibold sm:text-[30px]", label && "mt-2", dark ? "text-white" : "text-navy")}>
          {href ? (
            <Link href={href} className="headline-link">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        {description && <p className={cn("mt-2 max-w-2xl text-[13px] leading-6", dark ? "text-white/60" : "text-ink-muted")}>{description}</p>}
      </div>
      {href && (
        <Link
          href={href}
          className={cn(
            "hidden shrink-0 items-center gap-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.1em] sm:inline-flex",
            dark ? "text-white/70 hover:text-white" : "text-navy hover:text-orange-ink",
          )}
        >
          All stories <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
