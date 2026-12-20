import { revalidatePath } from "next/cache";

import { getRepository, getScriptRepository } from "@/lib/data";
import type { Actor, NewsRepository } from "@/lib/data/types";
import { absoluteUrl } from "@/lib/site";
import { resolveArticleCanonical } from "@/lib/article-seo";
import type { Article, ArticleView } from "@/lib/types";
import { promoteMediaFiles, removePublicDerivatives, verifyScheduledDerivatives } from "@/lib/media/storage";

export async function revalidateArticleChange(
  repo: NewsRepository, before: Article | null, after: Article | null, previousTagIds: string[] = [],
): Promise<void> {
  if (before?.status !== "published" && after?.status !== "published") return;
  const paths = new Set(["/", "/latest", "/rss.xml", "/sitemap.xml", "/news-sitemap.xml"]);
  const articles = [before, after].filter((article): article is Article => Boolean(article));
  const sectionIds = new Set(articles.flatMap((article) => [article.categoryId, ...(article.secondaryCategoryIds ?? [])]));
  const authorIds = new Set(articles.map((article) => article.authorId));
  const [sections, authors, tags, tagIds, dependents] = await Promise.all([
    repo.listCategories(), repo.listAuthors(), repo.listTags(), after ? repo.listArticleTagIds(after.id) : [],
    Promise.all([...new Set(articles.map(({ slug }) => slug))].map((slug) => repo.listCanonicalDependents(slug))),
  ]);
  for (const { slug } of articles) {
    paths.add("/news/" + slug);
    paths.add("/og/" + slug);
  }
  for (const slug of dependents.flat()) paths.add("/news/" + slug);
  for (const { id, slug } of sections) if (sectionIds.has(id)) paths.add("/section/" + slug);
  for (const { id, slug } of authors) if (authorIds.has(id)) paths.add("/author/" + slug);
  const affectedTags = new Set([...previousTagIds, ...tagIds]);
  for (const { id, slug } of tags) if (affectedTags.has(id)) paths.add("/tag/" + slug);
  for (const path of paths) revalidatePath(path);
}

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
export async function publishMediaAssets(ids: string[], articleId?: string): Promise<number> {
  if (!ids.length) return 0;
  const repo = getScriptRepository();
  let promoted = 0;

  for (const id of ids) {
    const asset = await repo.getMedia(id);
    if (!asset) throw new Error(`Required media ${id} is missing.`);
    const scopedUse = asset.rights === "fair-dealing" && Boolean(articleId && await approvedPhotographUse(repo, articleId, id));
    if (asset.rights === "fair-dealing" && articleId && !scopedUse) throw new Error("Record an editorial-use decision for this article and photograph.");
    if (asset.isPublic) continue;

    const variants = await promoteMediaFiles(asset, scopedUse);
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
    if (!asset || await repo.isMediaInPublishedArticle(id)) continue;

    await removePublicDerivatives(asset);

    for (const key of ["hero", "medium", "thumb", "og", "avif"] as const) {
      const variant = asset.variants[key];
      if (variant) variant.publicUrl = undefined;
    }

    await repo.setMediaVariants(id, asset.variants);
    await repo.unpublishMedia([id]);
  }
}

export async function publishDueArticles(): Promise<number> {
  const repo = getScriptRepository();
  const now = Date.now();
  const due: Article[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const scheduled = await repo.listAdminArticles({ status: "scheduled", page, perPage: 50 });
    due.push(...scheduled.items.filter((article) => article.scheduledFor && Date.parse(article.scheduledFor) <= now));
    totalPages = scheduled.totalPages;
    page += 1;
  } while (page <= totalPages);

  let published = 0;
  for (const article of due) {
    if (!article.scheduledFor || !article.scheduledRevision) continue;
    try {
      const validation = await validateForPublication(article, repo);
      if (validation.blocking.length) throw new Error(validation.blocking.join(" "));
      const media = [];
      for (const id of collectMediaIds(article)) {
        const asset = await repo.getMedia(id);
        if (!asset) throw new Error("Required media is missing.");
        const scoped = asset.rights === "fair-dealing" && await approvedPhotographUse(repo, article.id, id);
        await verifyScheduledDerivatives(asset, scoped);
        media.push({ id, updatedAt: asset.updatedAt });
      }

      const updated = await repo.publishIfScheduled(article.id, {
        scheduledFor: article.scheduledFor, expectedUpdatedAt: article.updatedAt, revision: article.scheduledRevision, media,
      });
      if (!updated) continue;
      published += 1;
      await revalidateArticleChange(repo, article, updated);
    } catch (error) {
      console.error("[scheduler] publication or cache refresh failed for " + article.id, error);
      await repo.logAudit({
        actorId: null, actorEmail: "scheduler", action: "article.publish_failed",
        entityType: "article", entityId: article.id, summary: "Scheduled publication or cache refresh failed", metadata: {},
      }).catch(() => undefined);
    }
  }
  return published;
}

/* -------------------------------------------------------------------------- */
/* Shared editorial publishing service (manual CMS + Publishing Studio)       */
/* -------------------------------------------------------------------------- */

export interface PublishValidation {
  blocking: string[];
  warnings: string[];
}

async function approvedPhotographUse(repo: NewsRepository, articleId: string, mediaId: string): Promise<boolean> {
  const [decision] = await repo.listAudit(1, { articleId, mediaId });
  return Boolean(decision && typeof decision.metadata.basis === "string" && decision.metadata.basis.trim().length >= 5);
}

export async function validateForPublication(article: Article, repository?: NewsRepository): Promise<PublishValidation> {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const repo = repository ?? await getRepository();

  if (!article.headline.trim()) blocking.push("The article has no headline.");
  if (!article.plainText.trim()) blocking.push("The article body is empty.");
  if (/TODO|LOREM IPSUM|\[insert/i.test(article.plainText)) blocking.push("The article still contains placeholder text.");
  if (!article.seo.title?.trim()) warnings.push("No SEO title. The headline will be used.");
  if (!article.seo.description?.trim()) warnings.push("No meta description. The article summary will be used.");
  if (!article.authorId) warnings.push("No author profile. The newsroom will be credited.");
  if (!article.featuredMediaId) warnings.push("No editorial photograph is selected.");
  const canonical = await resolveArticleCanonical(article, (slug) => repo.getPublishedArticleBySlug(slug));
  if (["invalid", "unavailable", "chain"].includes(canonical.reason)) warnings.push("The saved canonical override is unsupported. The article URL will be used.");
  if (article.seo.noindex) warnings.push("The article is marked noindex and will be excluded from search.");

  const figureIds = (article.contentJson.content ?? [])
    .filter((n) => n.type === "figure")
    .map((n) => String(n.attrs?.mediaId ?? ""));
  if (article.featuredMediaId && figureIds.includes(article.featuredMediaId)) {
    blocking.push("The featured photograph also appears in the body. Remove the duplicate figure.");
  }

  for (const id of collectMediaIds(article)) {
    const media = await repo.getMedia(id);
    if (!media) {
      blocking.push(`Referenced media ${id} no longer exists.`);
      continue;
    }
    if (!["owned", "licensed", "cc-by", "public-domain"].includes(media.rights)
      && !(media.rights === "fair-dealing" && await approvedPhotographUse(repo, article.id, id))) {
      blocking.push(`"${media.altText}" is not cleared for publication (rights: ${media.rights}). Clear rights in Media first.`);
    }
    if ((id === article.featuredMediaId || id === article.seo.ogMediaId) && !media.altText.trim()) {
      blocking.push("Add alternative text to the featured or social photograph.");
    }
    if (!media.storagePath.startsWith(`${media.id}/`)) blocking.push(`"${media.altText}" has an invalid storage path.`);
  }
  return { blocking, warnings };
}

export interface PublishResult {
  articleId: string;
  slug: string;
  url: string;
  alreadyPublished: boolean;
  verified: boolean;
  warnings: string[];
}

/**
 * The single publish path. Promotes cleared media first, then flips status
 * through the repository (which enforces roles/RLS), revalidates public
 * surfaces, and verifies the public URL actually serves the article.
 * An already-published edit refreshes media and public output with its original publication date.
 */
export async function publishArticleById(
  articleId: string,
  actor: Actor,
  opts: { expectedApprovalHash?: string | null; authorization?: { method: string; instruction: string; sessionId: string; sources: string[] } } = {},
): Promise<PublishResult> {
  if (!["admin", "editor"].includes(actor.role)) {
    throw new Error("Only editors and administrators can publish.");
  }
  const repo = await getRepository();
  const article = await repo.getArticleById(articleId);
  if (!article) throw new Error("That article no longer exists.");

  const url = absoluteUrl(`/news/${article.slug}`);
  if (article.status === "archived") throw new Error("Archived articles cannot be published from here.");

  const validation = await validateForPublication(article);
  if (validation.blocking.length) throw new Error(validation.blocking.join(" "));

  if (opts.expectedApprovalHash) {
    const { approvalHash } = await import("@/lib/ai/editorial");
    const current = approvalHash(article, await repo.listArticleTagIds(article.id));
    if (current !== opts.expectedApprovalHash) {
      throw new Error("This article changed after approval. Review the current revision and approve it again.");
    }
  }

  await publishMediaAssets(collectMediaIds(article), article.id);
  if (article.status === "published") {
    await revalidateArticleChange(repo, article, article);
    return { articleId, slug: article.slug, url, alreadyPublished: true, verified: true, warnings: validation.warnings };
  }
  const published = await repo.setArticleStatus(article.id, "published", actor, {
    publishedAt: new Date().toISOString(),
    ...(opts.expectedApprovalHash ? { expectedUpdatedAt: article.updatedAt, note: "Reviewed and approved in the AI Publishing Studio" } : { note: "Published through the shared editorial service" }),
  });

  await revalidateArticleChange(repo, article, published);

  let verified = false;
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "SautiMtaaniPostPublishCheck/1.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const body = res.ok ? await res.text() : "";
    verified = res.ok && body.includes(published.headline.slice(0, 40));
  } catch {
    verified = false;
  }
  await repo.logAudit({
    actorId: actor.id, actorEmail: actor.email, action: "article.publish",
    entityType: "article", entityId: published.id,
    summary: verified ? "Published and public URL verified" : "Published; public URL verification pending",
    metadata: { url, verified, approved: Boolean(opts.expectedApprovalHash), approvalHash: opts.expectedApprovalHash ?? null, ...(opts.authorization ? { authorization: opts.authorization } : {}), warnings: validation.warnings },
  });
  return { articleId, slug: published.slug, url, alreadyPublished: false, verified, warnings: validation.warnings };
}
