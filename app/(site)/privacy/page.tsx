import type { Metadata } from "next";

import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "What Sauti Mtaani News collects, why, how long it is kept and how to exercise your data rights.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="shell py-10">
      <p className="kicker">Privacy</p>
      <h1 className="mt-2 font-serif text-[36px] leading-tight font-semibold text-navy sm:text-[48px]">
        Privacy notice
      </h1>
      <p className="mt-3 text-[12px] uppercase tracking-[0.12em] text-ink-faint">Last reviewed: December 2026</p>

      <div className="mt-8 max-w-3xl space-y-8 text-[15px] leading-7 text-ink-body">
        <section>
          <h2 className="font-serif text-[24px] text-navy">Who controls your data</h2>
          <p className="mt-2">
            Sauti Mtaani News, Nairobi, Kenya, is the data controller for this website.
            {SITE.contactEmail.length > 0 ? (
              <>
                {" "}Data-protection enquiries can be sent to{" "}
                <a href={`mailto:${SITE.contactEmail}`} className="text-navy underline decoration-orange underline-offset-4">
                  {SITE.contactEmail}
                </a>
                .
              </>
            ) : null}{" "}
            The civic platform at sautimtaani.site is a separate service with its own privacy notice.
          </p>
        </section>

        <section>
          <h2 className="font-serif text-[24px] text-navy">What we collect</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5">
            <li>
              <strong>Sauti Mtaani News subscriptions:</strong> your email address, the version of the consent
              wording you accepted, the time of consent, a hashed form of your IP address and your browser
              user agent (for abuse prevention). Confirmation is double opt-in.
            </li>
            <li>
              <strong>Reading statistics:</strong> aggregate daily view counts per article. We do not store
              per-visitor rows, profiles or advertising identifiers.
            </li>
            <li>
              <strong>Staff accounts:</strong> for newsroom users, Supabase Auth stores the account
              email and session. Newsroom roles are stored in the news-specific roles table.
            </li>
            <li>
              <strong>Technical logs:</strong> standard server logs used to keep the service secure and
              available, including IP address and request metadata, retained for a short operational period.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="font-serif text-[24px] text-navy">Cookies and browser storage</h2>
          <p className="mt-2">
            We do not run advertising or cross-site tracking scripts. Visitors do not receive marketing
            cookies. A session cookie is set only when a member of the newsroom signs in to the administrative
            area. Your browser&apos;s session storage may hold a single flag so that the same article is not
            counted twice in one browser session.
          </p>
        </section>

        <section>
          <h2 className="font-serif text-[24px] text-navy">Why we process it</h2>
          <p className="mt-2">
            To send the updates you asked for, to confirm consent, to prevent abuse, to understand which
            reporting is read, and to operate the publication securely. We rely on your consent for newsletter
            messages and on legitimate interests for security and aggregate measurement. You can withdraw
            consent at any time using the unsubscribe link in every email.
          </p>
        </section>

        <section>
          <h2 className="font-serif text-[24px] text-navy">Retention</h2>
          <p className="mt-2">
            Pending subscriptions that are never confirmed are removed periodically. Unsubscribed addresses
            are retained in a suppression list so that we do not email you again. Aggregate view counts carry
            no personal identifiers and are kept for editorial reporting.
          </p>
        </section>

        <section>
          <h2 className="font-serif text-[24px] text-navy">Your rights</h2>
          <p className="mt-2">
            Under the Kenya Data Protection Act 2019 you may request access to your personal data, correction
            of inaccurate data, deletion, restriction of processing, or object to processing. Email the
            address above and include enough information for us to locate your subscription. You also have the
            right to complain to the Office of the Data Protection Commissioner.
          </p>
        </section>
      </div>
    </div>
  );
}
