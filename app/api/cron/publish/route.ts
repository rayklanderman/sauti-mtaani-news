import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { getRepository, getScriptRepository } from "@/lib/data";
import { resolveDataSource, serverEnv } from "@/lib/env.server";

export const dynamic = "force-dynamic";

/**
 * Publishes due scheduled articles. Call from a scheduler (Vercel Cron) with
 * `Authorization: Bearer $CRON_SECRET`. Never runs database-wide, destructive work.
 */
export async function GET(request: Request) {
  const secret = serverEnv.cronSecret;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || header !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    if (resolveDataSource() === "supabase") {
      const repo = getScriptRepository();
      const scheduled = await repo.listAdminArticles({ status: "scheduled", perPage: 100 });
      const due = scheduled.items.filter(
        (article) => article.scheduledFor && new Date(article.scheduledFor).getTime() <= Date.now(),
      );
      for (const article of due) {
        await repo.setArticleStatus(article.id, "published", { id: null, email: "cron", role: "admin" }, {
          publishedAt: article.scheduledFor,
          note: "Published automatically by the scheduler",
        });
        revalidatePath(`/news/${article.slug}`);
      }
      revalidatePath("/");
      return NextResponse.json({ published: due.length });
    }

    const repo = await getRepository();
    const scheduled = await repo.listAdminArticles({ status: "scheduled", perPage: 100 });
    const due = scheduled.items.filter(
      (article) => article.scheduledFor && new Date(article.scheduledFor).getTime() <= Date.now(),
    );
    for (const article of due) {
      await repo.setArticleStatus(article.id, "published", { id: null, email: "cron", role: "admin" }, {
        publishedAt: article.scheduledFor,
        note: "Published automatically by the scheduler",
      });
      revalidatePath(`/news/${article.slug}`);
    }
    revalidatePath("/");
    return NextResponse.json({ published: due.length });
  } catch (error) {
    console.error("[cron] publish failed", error);
    return NextResponse.json({ error: "Publish run failed" }, { status: 500 });
  }
}
