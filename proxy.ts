import { NextResponse, type NextRequest } from "next/server";

const ADMIN = "/admin";

function csp(nonce: string, allowExternalImages = false): string {
  const dev = process.env.NODE_ENV !== "production";
  const connect = ["'self'"];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  if (url) {
    try {
      connect.push(new URL(url).origin);
    } catch {
      // Ignore malformed configuration here; the app reports it elsewhere.
    }
  }
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Staff-only Publishing Studio pages preview external research photo
    // candidates before rights are cleared; the public site stays strict.
    allowExternalImages ? "img-src 'self' data: blob: https:" : "img-src 'self' data: blob: https://*.supabase.co",
    "font-src 'self' data:",
    `connect-src ${connect.join(" ")}`,
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://platform.twitter.com/embed/Tweet.html",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = csp(nonce, request.nextUrl.pathname.startsWith("/publishing"));
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("x-pathname", request.nextUrl.pathname);
  headers.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("x-pathname", request.nextUrl.pathname);

  const path = request.nextUrl.pathname;
  const guarded = (path.startsWith(ADMIN) && path !== `${ADMIN}/login` && path !== `${ADMIN}/forgot-password`) || path.startsWith("/publishing");
  if (guarded) {
    const hasLocal = request.cookies.has("smn_session");
    const hasSupabase = request.cookies.getAll().some((cookie) => cookie.name.startsWith("sb-"));
    if (!hasLocal && !hasSupabase) {
      const url = request.nextUrl.clone();
      url.pathname = `${ADMIN}/login`;
      url.search = `?next=${encodeURIComponent(path)}`;
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/|brand/|media/).*)"],
};

