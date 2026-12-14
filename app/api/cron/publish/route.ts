import { NextResponse } from "next/server";

import { serverEnv } from "@/lib/env.server";
import { publishDueArticles } from "@/lib/publishing";

export const dynamic = "force-dynamic";

/**
 * Scheduled publication endpoint. Protected by CRON_SECRET. Publication,
 * approved-media promotion, audit and cache invalidation happen in one trusted
 * server path; there is no database RPC callable by readers.
 */
export async function GET(request: Request) {
  const secret = serverEnv.cronSecret;
  const header = request.headers.get("authorization") ?? "";

  if (!secret || header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const published = await publishDueArticles();
    return NextResponse.json({ published });
  } catch (error) {
    console.error("[cron] scheduled publication failed", error);
    return NextResponse.json({ error: "Publish run failed" }, { status: 500 });
  }
}
