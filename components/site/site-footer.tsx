import Link from "next/link";
import { ArrowUpRight, Rss } from "lucide-react";

import { LogoMark } from "@/components/brand/logo";
import { FOOTER_NAV, SITE } from "@/lib/site";
import type { Category } from "@/lib/types";

export function SiteFooter({ categories }: { categories: Category[] }) {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-12 bg-navy-900 text-cream">
      <div className="shell grid gap-10 py-10 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-3">
            <LogoMark className="size-10" />
            <div>
              <p className="font-sans text-[17px] font-bold uppercase leading-tight tracking-wide text-white">
                <span className="whitespace-nowrap">Sauti Mtaani</span> <span className="text-orange">News</span>
              </p>
              <p className="mt-0.5 text-xs italic leading-snug text-cream/70">Governance · Development · Community</p>
            </div>
          </div>
          <p className="mt-4 max-w-xs text-[13px] leading-6 text-cream/65">
            Governance · Development · Community. Reporting from Nairobi, Kenya.
          </p>
          <a
            href={SITE.civic.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-1.5 border border-cream/25 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-cream hover:border-orange hover:text-white"
          >
            Civic platform
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Sections</p>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]">
            {categories.slice(0, 12).map((category) => (
              <li key={category.id}>
                <Link href={`/section/${category.slug}`} className="text-cream/75 hover:text-white">
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">The newsroom</p>
          <ul className="mt-4 space-y-2.5 text-[13px]">
            {FOOTER_NAV.filter((item) => process.env.RESEND_API_KEY || item.href !== "/#newsletter").map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-cream/75 hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/admin/login" className="text-cream/45 hover:text-white">
                Staff sign-in
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Corrections and tips</p>
          <p className="mt-4 text-[13px] leading-6 text-cream/65">
            Corrections are published against the original article. Send documentation to the editorial desk.
          </p>
          {SITE.editorialEmail.length > 0 ? (
            <a
              href={`mailto:${SITE.editorialEmail}`}
              className="mt-2 inline-block text-[13px] text-cream underline decoration-orange underline-offset-4 hover:text-white"
            >
              {SITE.editorialEmail}
            </a>
          ) : null}
          <div className="mt-5 flex items-center gap-3">
            <Link
              href="/rss.xml"
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-cream/70 hover:text-white"
            >
              <Rss className="size-3.5" aria-hidden="true" /> RSS
            </Link>
            <span className="text-cream/25">|</span>
            <a
              href={SITE.civic.resultsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold uppercase tracking-[0.1em] text-cream/70 hover:text-white"
            >
              Poll results
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="shell flex flex-col gap-3 py-5 text-[11px] text-cream/50 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} Sauti Mtaani News. All rights reserved. Published in Nairobi.
          </p>
          <p className="max-w-xl leading-5">
            Polling data referenced in our reporting is operated by the Sauti Mtaani civic platform. Figures
            are dated snapshots, clearly attributed, and are not representative surveys.
          </p>
        </div>
      </div>
    </footer>
  );
}
