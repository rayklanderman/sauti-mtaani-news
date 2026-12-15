import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/admin/login-form";
import { LogoMark } from "@/components/brand/logo";
import { getSessionUser } from "@/lib/auth/session";
import { resolveDataSource } from "@/lib/env.server";

export const metadata: Metadata = {
  title: "Staff sign-in",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const user = await getSessionUser();
  if (user) {
    redirect(next && !next.startsWith("//") && (next.startsWith("/admin") || next.startsWith("/publishing") || next.startsWith("/preview")) ? next : "/admin");
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden bg-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Link href="/" className="flex items-center gap-3">
          <LogoMark className="size-11" />
          <div>
            <p className="font-serif text-2xl font-semibold leading-none">Sauti Mtaani News</p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.4em] text-orange">News</p>
          </div>
        </Link>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Editorial system</p>
          <h1 className="mt-3 max-w-md font-serif text-[40px] leading-tight text-white">
            Publishing, with the record attached.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-white/60">
            Drafts, review, scheduling, corrections and revisions are recorded here. Access is limited to
            provisioned newsroom accounts.
          </p>
        </div>
        <p className="text-[11px] text-white/35">
          Sauti Mtaani News is a separate publication from the Sauti Mtaani civic platform.
        </p>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <p className="kicker">Staff access</p>
          <h2 className="mt-2 font-serif text-[30px] font-semibold text-navy">Sign in</h2>
          <p className="mt-2 text-[13px] leading-6 text-ink-muted">
            Newsroom accounts only. Public visitors do not need an account to read the news.
          </p>
          <div className="mt-6">
            <LoginForm next={next} />
          </div>
          {resolveDataSource() === "filesystem" && (
            <p className="mt-6 border border-rule bg-cream p-3 text-[11px] leading-5 text-ink-muted">
              Local development mode: sign-in uses the newsroom credentials in <code>.env.local</code>. This
              mode is not intended for production.
            </p>
          )}
          <p className="mt-6 text-center text-[11px] text-ink-faint">
            <Link href="/" className="underline hover:text-navy">
              Return to the public site
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
