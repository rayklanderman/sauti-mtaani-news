import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { NewsletterForm } from "@/components/site/newsletter-form";
import { getRepository } from "@/lib/data";

export async function NewsletterSection() {
  // Subscription stays disabled until email delivery is actually configured.
  if (!process.env.RESEND_API_KEY) return null;

  let consentText =
    "I agree to receive occasional email updates from Sauti Mtaani News. I can unsubscribe at any time.";

  try {
    const settings = await (await getRepository()).getSettings();
    consentText = settings.newsletterConsentText;
  } catch {
    // Use the default consent wording if settings cannot be read.
  }

  return (
    <section id="newsletter" className="bg-navy text-white">
      <div className="shell grid gap-8 py-12 lg:grid-cols-12 lg:items-center lg:py-16">
        <div className="lg:col-span-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">The brief</p>
          <h2 className="mt-2 font-serif text-[30px] leading-tight text-white sm:text-[36px]">
            Reporting that follows the public record
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-6 text-white/65">
            Occasional email updates on governance, development and community reporting. No marketing lists, no
            data sales, and a one-click unsubscribe in every message.
          </p>
          <Link
            href="/about#standards"
            className="mt-4 inline-flex items-center gap-1 text-[12px] font-semibold text-white/75 underline decoration-orange underline-offset-4 hover:text-white"
          >
            Our editorial standards <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="lg:col-span-7">
          <NewsletterForm consentText={consentText} />
        </div>
      </div>
    </section>
  );
}
