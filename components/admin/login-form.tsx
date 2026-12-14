"use client";

import { useActionState } from "react";

import { loginAction, type LoginState } from "@/app/actions/auth";

const initial: LoginState = { status: "idle" };

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, initial);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? "/admin"} />
      <div>
        <label htmlFor="email" className="label">
          Email address
        </label>
        <input id="email" name="email" type="email" required autoComplete="username" className="input" />
      </div>
      <div>
        <label htmlFor="password" className="label">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="current-password"
          className="input"
        />
      </div>
      {state.status === "error" && (
        <p role="alert" className="border-l-4 border-red-400 bg-red-50 px-3 py-2 text-[13px] text-red-800">
          {state.message ?? state.fieldErrors?.email ?? "Sign-in failed."}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? "Signing in…" : "Sign in to the newsroom"}
      </button>
      <p className="text-center text-[12px] text-ink-muted">
        <a href="/admin/forgot-password" className="underline underline-offset-4 hover:text-navy">
          Forgotten your password?
        </a>
      </p>
    </form>
  );
}
