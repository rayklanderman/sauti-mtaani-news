import Link from "next/link";
import { ArrowUpRight, BarChart3 } from "lucide-react";

import { SITE } from "@/lib/site";

export function CivicBand({ compact = false }: { compact?: boolean }) {
  return (
    <section className={compact ? "my-10 border border-rule bg-cream p-6" : "bg-navy text-white"}>
      <div className={compact ? "" : "shell py-10 sm:py-12"}>
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className={compact ? "kicker" : "text-[10px] font-bold uppercase tracking-[0.16em] text-orange"}>
              The civic record
            </p>
            <h2
              className={
                compact
                  ? "mt-2 font-serif text-2xl leading-tight text-navy"
                  : "mt-2 font-serif text-[28px] leading-tight text-white sm:text-[34px]"
              }
            >
              Follow the public record behind the reporting
            </h2>
            <p className={compact ? "mt-3 text-sm leading-6 text-ink-muted" : "mt-3 max-w-2xl text-sm leading-6 text-white/70"}>
              [PERSON_NAME] runs the civic platform where residents can rate county Women Representatives,
              read published results and follow county-level public information. The newsroom and the civic
              platform are separate products sharing public-interest reporting.
            </p>
          </div>
          <div className="flex flex-col gap-3 lg:col-span-5 lg:items-end">
            <a
              href={SITE.civic.pollUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={compact ? "btn btn-primary w-full justify-between sm:w-auto" : "btn btn-accent w-full justify-between sm:w-auto"}
            >
              <span className="inline-flex items-center gap-2">
                <BarChart3 className="size-4" aria-hidden="true" />
                Women Representatives poll
              </span>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
            <a
              href={SITE.civic.resultsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={
                compact
                  ? "inline-flex items-center gap-1 text-[12px] font-semibold text-navy underline decoration-orange underline-offset-4"
                  : "inline-flex items-center gap-1 text-[12px] font-semibold text-white/80 underline decoration-orange underline-offset-4 hover:text-white"
              }
            >
              Read the live results and methodology
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
            <p className={compact ? "text-[11px] leading-5 text-ink-faint" : "text-[11px] leading-5 text-white/45 lg:text-right"}>
              Voluntary, self-selected participation. Not a scientific or representative survey. Newsroom
              references to poll figures always carry a retrieval date.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
