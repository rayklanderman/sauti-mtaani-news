import type { Metadata } from "next";
import Link from "next/link";

import { ForgotPasswordForm } from "@/components/admin/password-forms";

export const metadata: Metadata = {
  title: "Reset your password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <p className="kicker">Staff access</p>
        <h1 className="mt-2 font-serif text-[30px] font-semibold text-navy">Reset your password</h1>
        <p className="mt-2 text-[13px] leading-6 text-ink-muted">
          Enter the address of your newsroom account. If it is provisioned, a reset link will be sent.
        </p>
        <div className="mt-6">
          <ForgotPasswordForm />
        </div>
        <p className="mt-6 text-center text-[11px] text-ink-faint">
          <Link href="/admin/login" className="underline hover:text-navy">
            Back to sign-in
          </Link>
        </p>
      </div>
    </div>
  );
}
