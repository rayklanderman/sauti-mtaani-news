"use server";

import { timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { setSessionCookie, clearSessionCookie, getSessionUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { resolveDataSource, serverEnv, supabaseConfigured } from "@/lib/env.server";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fieldErrors, loginSchema } from "@/lib/validation/schemas";
import type { EditorRole, SessionUser } from "@/lib/types";

export interface LoginState {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
}

function safeNext(value: string | null): string {
  if (!value || value.startsWith("//")) return "/admin";
  if (!value.startsWith("/admin") && !value.startsWith("/publishing") && !value.startsWith("/preview")) return "/admin";
  return value;
}

function matches(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function localUsers(): { email: string; password: string; role: EditorRole; name: string; id: string }[] {
  const users: { email: string; password: string; role: EditorRole; name: string; id: string }[] = [
    {
      email: serverEnv.devAdminEmail.toLowerCase(),
      password: serverEnv.devAdminPassword ?? "sauti-news-dev-2026",
      role: "admin" as const,
      name: "Newsroom Administrator",
      id: "00000000-0000-4000-8000-0000000000aa",
    },
  ];
  if (serverEnv.devEditorPassword) {
    users.push({
      email: "editor@sauti.local",
      password: serverEnv.devEditorPassword,
      role: "editor",
      name: "News Editor",
      id: "00000000-0000-4000-8000-0000000000bb",
    });
  }
  if (serverEnv.devContributorPassword) {
    users.push({
      email: "contributor@sauti.local",
      password: serverEnv.devContributorPassword,
      role: "contributor",
      name: "Contributor",
      id: "00000000-0000-4000-8000-0000000000cc",
    });
  }
  return users;
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const headerList = await headers();
  const ip = clientIp(headerList);
  const limit = rateLimit(`login:${ip ?? "unknown"}`, 10, 15 * 60 * 1000);
  if (!limit.ok) {
    return { status: "error", message: "Too many sign-in attempts. Try again in a few minutes." };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  }

  if (resolveDataSource() === "filesystem") {
    if (process.env.NODE_ENV === "production" && !serverEnv.devAdminPassword) {
      return { status: "error", message: "Local sign-in is disabled in production until NEWS_DEV_ADMIN_PASSWORD is configured." };
    }
    const user = localUsers().find((entry) => entry.email === parsed.data.email.toLowerCase());
    if (!user || !matches(parsed.data.password, user.password)) {
      await auditFailure(parsed.data.email);
      return { status: "error", message: "The email or password is incorrect." };
    }
    const session: SessionUser = { id: user.id, email: user.email, role: user.role, displayName: user.name };
    await setSessionCookie(session);
    redirect(safeNext(formData.get("next") as string | null));
  }

  if (!supabaseConfigured()) {
    return { status: "error", message: "Authentication is not configured on this deployment." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    await auditFailure(parsed.data.email);
    return { status: "error", message: "The email or password is incorrect." };
  }

  const { data: roleRow } = await supabase
    .from("news_editor_roles")
    .select("role, is_active, display_name")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (!roleRow?.is_active) {
    await supabase.auth.signOut();
    return { status: "error", message: "This account does not have newsroom access." };
  }

  try {
    await (await getRepository()).logAudit({
      actorId: data.user.id,
      actorEmail: data.user.email ?? null,
      action: "auth.login",
      entityType: "session",
      entityId: null,
      summary: "Staff signed in",
      metadata: {},

    });
  } catch {
    // Auditing must not block a valid sign-in.
  }

  redirect(safeNext(formData.get("next") as string | null));
}

export async function auditFailure(email: string) {
  try {
    await (await getRepository()).logAudit({
      actorId: null,
      actorEmail: email,
      action: "auth.login_failed",
      entityType: "session",
      entityId: null,
      summary: "Failed sign-in attempt",
      metadata: {},

    });
  } catch {
    // Best effort.
  }
}

export async function logoutAction() {
  if (resolveDataSource() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  await clearSessionCookie();
  redirect("/admin/login");
}

export async function requestPasswordResetAction(_prev: { status: string; message?: string }, formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }
  if (resolveDataSource() === "filesystem" || !supabaseConfigured()) {
    return {
      status: "success",
      message: "Local development mode uses the credentials in .env.local. Password reset email is only available with Supabase Auth configured.",
    };
  }
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/auth/callback?next=/auth/reset-password`,
  });
  return { status: "success", message: "If that address has a newsroom account, a reset link has been sent." };
}

export async function updatePasswordAction(_prev: { status: string; message?: string }, formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 12) {
    return { status: "error", message: "Use a password of at least 12 characters." };
  }
  const user = await getSessionUser();
  if (!user) return { status: "error", message: "Your reset session has expired. Request a new link." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { status: "error", message: error.message };
  return { status: "success", message: "Password updated. You can now sign in." };
}


