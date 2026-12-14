import type { Metadata } from "next";
import Link from "next/link";

import { CivicBand } from "@/components/site/civic-band";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "About, editorial standards and corrections",
  description:
    "Who publishes Sauti Mtaani News, how reporting is sourced and verified, our corrections policy, and how publication affiliations are disclosed.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="pb-4">
      <div className="border-b border-rule bg-cream">
        <div className="shell py-10">
          <p className="kicker">The newsroom</p>
          <h1 className="mt-2 max-w-3xl font-serif text-[36px] leading-[1.05] font-semibold text-navy sm:text-[52px]">
            About Sauti Mtaani News
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-7 text-ink-muted">
            Sauti Mtaani News reports on governance, development and community life in Nairobi. It is a
            separate publication from the Sauti Mtaani civic participation platform, with its own
            editorial desk, deployment and publishing workflow.
          </p>
        </div>
      </div>

      <div className="shell grid gap-10 py-10 lg:grid-cols-12">
        <nav aria-label="On this page" className="lg:col-span-3">
          <div className="sticky top-4 border border-rule bg-cream p-4 text-[13px]">
            <p className="kicker">On this page</p>
            <ul className="mt-3 space-y-2">
              <li><a href="#who" className="text-navy hover:text-orange-ink">Who we are</a></li>
              <li><a href="#standards" className="text-navy hover:text-orange-ink">Editorial standards</a></li>
              <li><a href="#sourcing" className="text-navy hover:text-orange-ink">Sourcing and verification</a></li>
              <li><a href="#affiliations" className="text-navy hover:text-orange-ink">Affiliations and funding</a></li>
              <li><a href="#corrections" className="text-navy hover:text-orange-ink">Corrections policy</a></li>
              <li><a href="#polls" className="text-navy hover:text-orange-ink">Polling data</a></li>
              <li><a href="#contact" className="text-navy hover:text-orange-ink">Contact</a></li>
            </ul>
          </div>
        </nav>

        <div className="prose-editorial space-y-9 lg:col-span-9">
          <section id="who">
            <h2 className="font-serif text-[28px] text-navy">Who we are</h2>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              Sauti Mtaani News is an editorial publication covering public leadership, public money and
              community life. Our reporting appears at <strong>news.sautimtaani.site</strong>. The civic
              platform at <strong>www.sautimtaani.site</strong> is operated separately and allows residents to
              take part in voluntary polls and read public information. Editorial decisions for this
              publication are made by its own news desk.
            </p>
          </section>

          <section id="standards">
            <h2 className="font-serif text-[28px] text-navy">Editorial standards</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-7 text-ink-body">
              <li>We attribute every factual assertion that is not self-evidently verifiable to a named source or document.</li>
              <li>We distinguish reported figures from independently verified figures, and dated snapshots from live data.</li>
              <li>We do not present estimates, projections or advocacy claims as established fact.</li>
              <li>Photographs carry a caption and a credit. We do not use synthetic imagery to depict real public events as documentary photography.</li>
              <li>Publication affiliations, funding relationships and editorial partnerships are disclosed on the article where they exist.</li>
            </ul>
          </section>

          <section id="sourcing">
            <h2 className="font-serif text-[28px] text-navy">Sourcing and verification</h2>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              Where possible we link directly to primary material: court records, Hansard, gazette notices,
              auditor reports, official programme documents and the original reporting we are summarising.
              Numeric claims are checked against the document that first published them. Where two reports of
              the same event give different figures, we say so and explain what the difference is.
            </p>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              Automated tools may assist with transcription or document search. They do not write published
              reporting, and every published sentence remains the responsibility of the editorial desk.
            </p>
          </section>

          <section id="affiliations">
            <h2 className="font-serif text-[28px] text-navy">Affiliations and funding</h2>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              Some reports are produced with the cooperation of a public office, a development partner or a
              community organisation. When that happens, the article carries a publication-affiliation notice.
              An affiliation does not give the partner approval over the text, and it does not convert public
              funds into private donations.
            </p>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              Where an article describes a public programme, the funding source is identified as public,
              philanthropic or private as clearly as the available documents allow.
            </p>
          </section>

          <section id="corrections">
            <h2 className="font-serif text-[28px] text-navy">Corrections policy</h2>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              When we get something materially wrong, we correct it promptly and say what changed. Corrections
              are attached to the article, with the time of the correction, rather than silently rewriting the
              record. Clarifications are used where the original was accurate but could reasonably be
              misread.
            </p>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              To request a correction, contact the editorial desk
              {SITE.editorialEmail.length > 0 ? (
                <>
                  {" "}at{" "}
                  <a href={`mailto:${SITE.editorialEmail}`} className="text-navy underline decoration-orange underline-offset-4">
                    {SITE.editorialEmail}
                  </a>
                </>
              ) : null}
              , with the article URL and the specific passage.
            </p>
          </section>

          <section id="polls">
            <h2 className="font-serif text-[28px] text-navy">Polling data</h2>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              The Sauti Mtaani civic platform operates voluntary, self-selected online polls. Those results
              are not a scientific or representative survey. When the newsroom references a poll figure, we
              state the retrieval date, link to the live results and methodology, and describe the limits of
              the data. We do not describe old figures as live results.
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-7 text-ink-body">
              <li>
                <a href={SITE.civic.pollUrl} target="_blank" rel="noopener noreferrer" className="text-navy underline decoration-orange underline-offset-4">
                  Women Representatives Performance Rankings 2026
                </a>
              </li>
              <li>
                <a href={SITE.civic.methodologyUrl} target="_blank" rel="noopener noreferrer" className="text-navy underline decoration-orange underline-offset-4">
                  How the rankings work
                </a>
              </li>
            </ul>
          </section>

          <section id="contact">
            <h2 className="font-serif text-[28px] text-navy">Contact</h2>
            <p className="mt-3 text-[15px] leading-7 text-ink-body">
              {SITE.editorialEmail.length > 0 && (
                <>
                  Editorial desk:{" "}
                  <a href={`mailto:${SITE.editorialEmail}`} className="text-navy underline decoration-orange underline-offset-4">
                    {SITE.editorialEmail}
                  </a>
                  .{" "}
                </>
              )}
              {SITE.contactEmail.length > 0 && (
                <>
                  General enquiries:{" "}
                  <a href={`mailto:${SITE.contactEmail}`} className="text-navy underline decoration-orange underline-offset-4">
                    {SITE.contactEmail}
                  </a>
                  .{" "}
                </>
              )}
              {SITE.editorialEmail.length === 0 && SITE.contactEmail.length === 0 && (
                <>Corrections and enquiries are handled by the editorial desk. </>
              )}
              We publish our{" "}
              <Link href="/privacy" className="text-navy underline decoration-orange underline-offset-4">
                privacy notice
              </Link>{" "}
              separately.
            </p>
          </section>
        </div>
      </div>

      <CivicBand compact />
    </div>
  );
}
