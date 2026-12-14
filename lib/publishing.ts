import { revalidatePath } from "next/cache";

import { getScriptRepository } from "@/lib/data";
import type { Article, ArticleView } from "@/lib/types";
import { promoteMediaFiles, removePublicDerivatives } from "@/lib/media/storage";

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
 * The only path that creates public media. Idempotent. Storage and database
 * writes are not atomic; derivatives are promoted before the article status
 * changes so a failure cannot expose an incomplete article.
 */
export async function publishMediaAssets(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  const repo = getScriptRepository();
  let promoted = 0;

  for (const id of ids) {
    const asset = await repo.getMedia(id);
    if (!asset) throw new Error(`Required media ${id} is missing.`);
    if (asset.isPublic) continue;

    const variants = await promoteMediaFiles(asset);
    await repo.setMediaVariants(id, variants);
    await repo.publishMedia([id]);
    promoted += 1;
  }

  return promoted;
}

/** Removes public derivatives, clears public URLs and unpublishes the asset. */
export async function withdrawMediaAssets(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const repo = getScriptRepository();

  for (const id of ids) {
    const asset = await repo.getMedia(id);
    if (!asset) continue;

    await removePublicDerivatives(asset);

    for (const key of ["hero", "medium", "thumb", "og", "avif"] as const) {
      const variant = asset.variants[key];
      if (variant) variant.publicUrl = undefined;
    }

    await repo.setMediaVariants(id, asset.variants);
    await repo.unpublishMedia([id]);
  }
}

/**
 * Scheduled publication. Media promotion happens first; the conditional status
 * transition then makes exactly one worker the publisher. A failed promotion
 * leaves the article scheduled for a later retry. No database RPC is involved.
 */
export async function publishDueArticles(): Promise<number> {
  const repo = getScriptRepository();
  const scheduled = await repo.listAdminArticles({ status: "scheduled", perPage: 100 });
  const now = new Date().getTime();
  const due = scheduled.items.filter(
    (article) => article.scheduledFor && new Date(article.scheduledFor).getTime() <= now,
  );

  let published = 0;

  for (const article of due) {
    try {
      await publishMediaAssets(collectMediaIds(article));

      const updated = await repo.publishIfScheduled(
        article.id,
        null,
        { id: null, email: "scheduler", role: "admin" },
        "Published by the server scheduler",
      );

      if (!updated) continue;

      await repo.logAudit({
        actorId: null,
        actorEmail: "scheduler",
        action: "article.publish_scheduled",
        entityType: "article",
        entityId: updated.id,
        summary: "Scheduled article published after media promotion",
        metadata: {},
      });

      revalidatePath(`/news/${updated.slug}`);
      revalidatePath("/");
      revalidatePath("/latest");
      published += 1;
    } catch (error) {
      console.error(`[scheduler] publication failed for ${article.id}`, error);
      try {
        await repo.logAudit({
          actorId: null,          actorEmail: "scheduler",
          action: "article.publish_failed",
          entityType: "article",
          entityId: article.id,
          summary: "Scheduled publication failed; article left scheduled",
          metadata: {},
        });
      } catch {
        // Audit must not hide the original failure.
      }
    }
  }

  return published;
}
