import { NextResponse } from "next/server";

import { getRepository } from "@/lib/data";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const ip = clientIp(request.headers) ?? "unknown";
  const limit = rateLimit(`views:${ip}`, 60, 60_000);
  if (!limit.ok) return new NextResponse(null, { status: 429 });

  let body: { articleId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof body.articleId !== "string" || !UUID.test(body.articleId)) {
    return NextResponse.json({ error: "Invalid article." }, { status: 400 });
  }

  try {
    await (await getRepository()).recordView(body.articleId);
  } catch (error) {
    console.error("[views] failed to record view", error);
    return new NextResponse(null, { status: 204 });
  }

  return new NextResponse(null, { status: 204 });
}
