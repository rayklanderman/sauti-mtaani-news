import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { resolveDataSource, serverEnv } from "@/lib/env.server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { EditorRole, SessionUser } from "@/lib/types";

import type { Actor } from "@/lib/data/types";

const COOKIE_NAME = "smn_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;

function sessionSecret(): string {
  const secret = serverEnv.sessionSecret;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("NEWS_SESSION_SECRET (32+ characters) is required for local session mode.");
  }
  return "sauti-mtaani-news-development-session-secret-do-not-use-in-production";
}

function sign(payload: string): string {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export interface LocalSession extends SessionUser {
  exp: number;
}

export function createSessionToken(user: SessionUser): string {
  const payload: LocalSession = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return null;

  const expected = sign(encoded);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as LocalSession;
    if (!payload?.id || !payload?.role || !payload?.email) return null;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!["admin", "editor", "contributor"].includes(payload.role)) return null;
    return {
      id: payload.id,
      email: payload.email,
      role: payload.role,
      displayName: payload.displayName || payload.email,
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, createSessionToken(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  if (resolveDataSource() === "filesystem") {
    const store = await cookies();
    return verifySessionToken(store.get(COOKIE_NAME)?.value);
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: roleRow } = await supabase
    .from("news_editor_roles")
    .select("role, display_name, is_active")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!roleRow?.is_active) return null;

  return {
    id: user.id,
    email: user.email ?? "",
    role: roleRow.role as EditorRole,
    displayName: roleRow.display_name || user.email || "Editor",
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");
  return user;
}

export async function requireRole(...roles: EditorRole[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    redirect("/admin?denied=1");
  }
  return user;
}

/** Server actions use this so failures are explicit rather than redirects. */
export async function requireActor(): Promise<Actor> {
  const user = await getSessionUser();
  if (!user) throw new Error("You must sign in to continue.");
  return { id: user.id, email: user.email, role: user.role };
}

export function actorFrom(user: SessionUser): Actor {
  return { id: user.id, email: user.email, role: user.role };
}

export function hashIp(ip: string | null): string | null {
  if (!ip) return null;
  return createHash("sha256").update(`${ip}:${serverEnv.ipHashSalt}`).digest("hex").slice(0, 64);
}

export const LOCAL_AUTH = {
  cookieName: COOKIE_NAME,
  ttlSeconds: SESSION_TTL_SECONDS,
};
