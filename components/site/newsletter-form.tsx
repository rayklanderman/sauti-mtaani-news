"use client";

import { useActionState } from "react";
import { ArrowRight } from "lucide-react";

import { subscribeAction, type NewsletterState } from "@/app/actions/newsletter";

const initialState: NewsletterState = { status: "idle" };

export function NewsletterForm({ consentText }: { consentText: string }) {
  const [state, formAction, pending] = useActionState(subscribeAction, initialState);

  if (state.status === "success") {
    return (
      <div role="status" className="border-l-4 border-orange bg-white/10 px-5 py-5">
        <p className="font-serif text-xl text-white">Check your inbox</p>
        <p className="mt-2 text-sm leading-6 text-white/80">{state.message}</p>
        {state.devConfirmUrl && (
          <p className="mt-3 break-all text-xs text-white/60">
            Development mode:{" "}
            <a href={state.devConfirmUrl} className="underline">
              open the confirmation link
            </a>
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="source" value="homepage" />
      <div className="hidden" aria-hidden="true">
        <label htmlFor="company">Company</label>
        <input id="company" name="company" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label htmlFor="newsletter-email" className="sr-only">
          Email address
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="newsletter-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="Your email address"
            aria-invalid={Boolean(state.fieldErrors?.email)}
            aria-describedby={state.fieldErrors?.email ? "newsletter-email-error" : undefined}
            className="h-11 min-w-0 flex-1 border border-white/25 bg-white/[PERSON_NAME] px-4 text-sm text-white placeholder:text-white/45 focus:border-orange focus:outline-none"
          />
          <button type="submit" disabled={pending} className="btn btn-accent h-11 shrink-0">
            {pending ? "Submitting…" : "Subscribe"}
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </div>
        {state.fieldErrors?.email && (
          <p id="newsletter-email-error" className="mt-2 text-xs text-orange">
            {state.fieldErrors.email}
          </p>
        )}
      </div>

      <div className="flex items-start gap-2.5">
        <input
          id="newsletter-consent"
          name="consent"
          type="checkbox"
          required
          className="mt-0.5 size-4 shrink-0 accent-[#EA580C]"
        />
        <label htmlFor="newsletter-consent" className="text-[12px] leading-5 text-white/70">
          {consentText}
        </label>
      </div>

      {state.status === "error" && (
        <p role="alert" className="text-sm text-orange">
          {state.message ?? state.fieldErrors?.consent ?? "Please check the form and try again."}
        </p>
      )}

      <p className="text-[11px] leading-5 text-white/45">
        We use a confirmation email to verify your address. Read our{" "}
        <a href="/privacy" className="underline hover:text-white">
          privacy notice
        </a>
        .
      </p>
    </form>
  );
}
