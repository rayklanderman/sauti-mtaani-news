import type { Metadata } from "next";
import Link from "next/link";

import { confirmAction } from "@/app/actions/subscription";

export const metadata: Metadata = { title: "Confirm subscription", robots: { index: false, follow: false } };

const MESSAGES: Record<string, { title: string; body: string }> = {
  done: { title: "Subscription confirmed", body: "You will receive occasional updates from the newsroom. Every message includes a one-click unsubscribe link." },
  already: { title: "Already confirmed", body: "This address is already on the list. No further action is needed." },
  invalid: { title: "Link not recognised", body: "This confirmation link is invalid or has expired. Subscribe again from the homepage to receive a new link." },
  rate: { title: "Too many attempts", body: "Please wait a little while and try again." },
};

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; status?: string }>;
}) {
  const { token, status } = await searchParams;
  const message = status ? MESSAGES[status] : null;

  return (
    <div className="shell max-w-2xl py-16">
      <p className="kicker">Newsletter</p>
      <h1 className="mt-2 font-serif text-[34px] leading-tight font-semibold text-navy">
        {message?.title ?? "Confirm your subscription"}
      </h1>
      <p className="mt-3 text-[14px] leading-7 text-ink-muted">
        {message?.body ??
          "Confirm that you want to receive occasional updates from Sauti Mtaani News. This step prevents someone else's address from being subscribed without permission."}
      </p>

      {!message && token && (
        <form action={confirmAction} className="mt-6">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="kind" value="confirm" />
          <button type="submit" className="btn btn-accent">
            Confirm subscription
          </button>
        </form>
      )}

      <div className="mt-8 flex gap-4 text-[12px] text-ink-faint">
        <Link href="/" className="underline hover:text-navy">Homepage</Link>
        <Link href="/privacy" className="underline hover:text-navy">Privacy notice</Link>
      </div>
    </div>
  );
}
