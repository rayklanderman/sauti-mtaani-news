import { NextResponse } from "next/server";

import { hashIp } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { resolveDataSource, supabaseAdminConfigured } from "@/lib/env.server";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * View recording is intentionally narrow: one article id, a per-IP limit and
 * (in [PERSON_NAME] mode) a database-backed serverless limiter. Privileged
 * aggregation never runs in the browser.
 */
export async function POST(request: Request) {
  const ip = clientIp(request.headers) ?? "unknown";
  const localLimit = rateLimit(`views:${ip}`, 60, 60_000);
  if (!localLimit.ok) return new NextResponse(null, { status: 429 });

  let body: { articleId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof body.articleId !== "string" || !UUID.test(body.articleId)) {
    return NextResponse.json({ error: "Invalid article." }, { status: 400 });
  }

  if (resolveDataSource() === "supabase") {
    if (!supabaseAdminConfigured()) {
      // Fail closed: without the narrowly-scoped server key we cannot record a
      // view safely. Reading the site is unaffected.
      return new NextResponse(null, { status: 204 });
    }
    const key = `views:${hashIp(ip) ?? "anon"}`;
    const { data: allowed, error } = await supabaseAdmin().rpc("news_consume_rate_limit", {
      p_key: key,
      p_limit: 60,
      p_window_seconds: 60,
    });
    if (error) {
      console.error("[views] rate limiter unavailable", error.message);
      return new NextResponse(null, { status: 204 });
    }
    if (allowed === false) return new NextResponse(null, { status: 429 });
  }

  try {
    await (await getRepository()).recordView(body.articleId);
  } catch (error) {
    console.error("[views] failed to record view", error);
  }

  return new NextResponse(null, { status: 204 });
}
