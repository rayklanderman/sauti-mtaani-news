import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/admin/password-forms";

export const metadata: Metadata = {
  title: "Set a new password",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <p className="kicker">Staff access</p>
        <h1 className="mt-2 font-serif text-[30px] font-semibold text-navy">Set a new password</h1>
        <p className="mt-2 text-[13px] leading-6 text-ink-muted">
          Choose a new password for your newsroom account.
        </p>
        <div className="mt-6">
          <ResetPasswordForm />
        </div>
      </div>
    </div>
  );
}
