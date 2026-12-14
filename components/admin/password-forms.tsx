"use client";

import { useActionState } from "react";

import { requestPasswordResetAction, updatePasswordAction } from "@/app/actions/auth";

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, { status: "idle" as const, message: "" });

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className="label">
          Email address
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" />
      </div>
      {state.message && (
        <p
          role="status"
          className={state.status === "error" ? "border-l-4 border-red-400 bg-red-50 px-3 py-2 text-[13px] text-red-800" : "border-l-4 border-green-500 bg-green-50 px-3 py-2 text-[13px] text-green-900"}
        >
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? "Sending…" : "Send reset link"}
      </button>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, { status: "idle" as const, message: "" });

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="password" className="label">
          New password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
          className="input"
        />
        <p className="mt-1 text-[11px] text-ink-faint">At least 12 characters.</p>
      </div>
      {state.message && (
        <p
          role="status"
          className={state.status === "error" ? "border-l-4 border-red-400 bg-red-50 px-3 py-2 text-[13px] text-red-800" : "border-l-4 border-green-500 bg-green-50 px-3 py-2 text-[13px] text-green-900"}
        >
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}

