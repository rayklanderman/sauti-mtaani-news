import type { Metadata } from "next";
import Link from "next/link";

import { confirmAction } from "@/app/actions/subscription";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false, follow: false } };

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string }>;
}) {
  const { token, status } = await searchParams;

  return (
    <div className="shell max-w-2xl py-16">
      <p className="kicker">Newsletter</p>
      <h1 className="mt-2 font-serif text-[34px] leading-tight font-semibold text-navy">
        {status === "done" ? "You have been unsubscribed" : "Unsubscribe from updates"}
      </h1>
      <p className="mt-3 text-[14px] leading-7 text-ink-muted">
        {status === "done"
          ? "Your address has been added to our suppression list. You will not receive further newsletter messages."
          : status === "invalid"
            ? "That unsubscribe link is not recognised. You can also reply to any newsletter email and ask to be removed."
            : "Confirm that you no longer wish to receive occasional updates from Sauti Mtaani News."}
      </p>

      {!status && token && (
        <form action={confirmAction} className="mt-6">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="kind" value="unsubscribe" />
          <button type="submit" className="btn btn-primary">
            Unsubscribe
          </button>
        </form>
      )}

      <Link href="/" className="mt-8 inline-block text-[12px] text-ink-faint underline hover:text-navy">
        Return to the homepage
      </Link>
    </div>
  );
}
