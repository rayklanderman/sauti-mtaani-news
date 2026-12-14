import Link from "next/link";
import { ArrowUpRight, Search } from "lucide-react";

import { Wordmark } from "@/components/brand/logo";
import type { BreakingStory, Category } from "@/lib/types";
import { formatDate } from "@/lib/utils";

import { BreakingTicker } from "./breaking-ticker";
import { MobileNav } from "./mobile-nav";
import { PrimaryNav } from "./primary-nav";

export function SiteHeader({
  categories,
  breaking,
}: {
  categories: Category[];
  breaking: BreakingStory[];
}) {
  const today = formatDate(new Date(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <header className="bg-navy text-white">
      <div className="hidden border-b border-white/10 text-cream/70 sm:block">
        <div className="shell flex h-9 items-center justify-between text-[10px] uppercase tracking-[0.13em]">
          <p>{today}</p>
          <p className="hidden md:block">Governance · Development · Community</p>
          <div className="flex items-center gap-5">
            <Link href="/about" className="hover:text-white">
              About us
            </Link>
            <a
              href="https://www.sautimtaani.site"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-white hover:text-orange"
            >
              Civic platform
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      <div className="shell flex items-center justify-between gap-4 py-2.5">
        <Wordmark />
        <div className="flex items-center gap-2">
          <Link
            href="/search"
            className="hidden size-10 items-center justify-center rounded-lg border border-white/25 text-cream hover:bg-white/10 hover:text-white sm:inline-flex"
            aria-label="Search"
          >
            <Search className="size-4" aria-hidden="true" />
          </Link>
          {process.env.RESEND_API_KEY ? (
            <Link href="/#newsletter" className="btn btn-accent hidden sm:inline-flex">
              Newsletter
            </Link>
          ) : null}
          <MobileNav categories={categories} />
        </div>
      </div>

      <div className="border-t border-white/10 bg-navy-900/60">
        <div className="shell">
          <PrimaryNav categories={categories} />
        </div>
      </div>

      <BreakingTicker stories={breaking} />
    </header>
  );
}
