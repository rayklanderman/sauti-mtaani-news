import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Supabase Auth callback for recovery and invite links. PKCE links carry
 * `code`; older email templates carry `token_hash` and `type`.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const requested = url.searchParams.get("next") ?? "/auth/reset-password";
  const next = requested.startsWith("/auth/") ? requested : "/admin";

  if (!url.searchParams.get("code") && !url.searchParams.get("token_hash")) {
    return NextResponse.redirect(new URL("/admin/login", url.origin));
  }

  const supabase = await createSupabaseServerClient();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash as string, type: (type ?? "recovery") as "recovery" });

  if (error) {
    console.error("[auth] callback failed", error.message);
    return NextResponse.redirect(new URL("/admin/forgot-password?error=link", url.origin));
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
