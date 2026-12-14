import { revalidatePath } from "next/cache";

import { getScriptRepository } from "@/lib/data";
import type { Article, ArticleView } from "@/lib/types";
import { promoteMediaFiles } from "@/lib/media/storage";

/** Every image an article intentionally publishes. */
export function collectMediaIds(article: Article | ArticleView): string[] {
  const ids = new Set<string>();
  if (article.featuredMediaId) ids.add(article.featuredMediaId);
  if (article.seo.ogMediaId) ids.add(article.seo.ogMediaId);

  for (const node of article.contentJson.content ?? []) {
    if (node.type === "figure" && node.attrs) {
      const mediaId = node.attrs.mediaId;
      if (typeof mediaId === "string" && mediaId) ids.add(mediaId);
    }
  }

  return Array.from(ids);
}

/**
 * The only application path that can create public media. Derivatives are
 * copied from the private bucket into the public bucket and the database flags
 * are updated together. Requires the narrowly-scoped service-role key.
 */
export async function publishMediaAssets(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const repo = getScriptRepository();
  let promoted = 0;

  for (const id of ids) {
    const asset = await repo.getMedia(id);
    if (!asset || asset.isPublic) continue;
    const variants = await promoteMediaFiles(asset);
    await repo.setMediaVariants(id, variants);
    await repo.publishMedia([id]);
    promoted += 1;
  }

  return promoted;
}

/**
 * Scheduled publication, consolidated in one trusted server path: status,
 * approved media, audit entry and cache invalidation. No anonymous RPC.
 */
export async function publishDueArticles(): Promise<number> {
  const repo = getScriptRepository();
  const scheduled = await repo.listAdminArticles({ status: "scheduled", perPage: 100 });
  const now = Date.now();
  const due = scheduled.items.filter(
    (article) => article.scheduledFor && new Date(article.scheduledFor).getTime() <= now,
  );

  let published = 0;

  for (const article of due) {
    const updated = await repo.setArticleStatus(
      article.id,
      "published",
      { id: null, email: "scheduler", role: "admin" },
      { note: "Published by the server scheduler" },
    );

    const mediaCount = await publishMediaAssets(collectMediaIds(updated));

    await repo.logAudit({
      actorId: null,
      actorEmail: "scheduler",
      action: "article.publish_scheduled",
      entityType: "article",
      entityId: updated.id,
      summary: `Scheduled article published (${mediaCount} media asset(s) promoted)`,
      metadata: {},
    });

    revalidatePath(`/news/${updated.slug}`);
    revalidatePath("/");
    revalidatePath("/latest");

    published += 1;
  }

  return published;
}
