"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { coveragePhotoIds, earlierCoverageParagraph, isEarlierCoverageParagraph } from "@/lib/ai/related-coverage";
import { rewriteFromSource } from "@/lib/ai/prepare";
import { assertPublicUrl } from "@/lib/ai/providers";
import { retrieveSubmittedSource } from "@/lib/ai/source-first";
import { findSessionByArticle, updateSession } from "@/lib/ai/store";
import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { downloadPublicImage } from "@/lib/media/public-image";
import { processImage } from "@/lib/media/process";
import { deleteMediaFiles, storeProcessedImage } from "@/lib/media/storage";
import type { MediaAsset, RichTextNode } from "@/lib/types";

const clearableRights = new Set<MediaAsset["rights"]>(["owned", "licensed", "cc-by", "public-domain", "fair-dealing"]);

export async function attachStudioPhotoAction(formData: FormData) {
  const actor = await requireActor();
  const articleId = String(formData.get("articleId") ?? "");
  const page = "/publishing/articles/" + encodeURIComponent(articleId);
  let newMediaId: string | undefined;
  let recorded = false;
  try {
    if (actor.role !== "admin" && actor.role !== "editor") throw new Error("Only editors and administrators can approve source photographs.");
    const repo = await getRepository();
    const article = await repo.getArticleById(articleId);
    if (!article || !["draft", "review"].includes(article.status)) throw new Error("Open an unpublished draft to attach a photograph.");

    const { session, story } = await getDraftStory(articleId);
    const selected = Number(formData.get("candidate") ?? -1);
    const suggestion = story?.images[selected];
    const file = formData.get("photoFile");
    const uploaded = file instanceof File && file.size > 0;
    const reuseId = String(formData.get("reusePhotoId") ?? "");
    const basis = String(formData.get("rightsBasis") ?? "").trim().slice(0, 800);
    let media: MediaAsset;
    if (reuseId) {
      const related = story?.coverage.slug ? await repo.getPublishedArticleBySlug(story.coverage.slug) : null;
      const prior = related && coveragePhotoIds(related).includes(reuseId) ? await repo.getMedia(reuseId) : null;
      if (!prior?.isPublic || !clearableRights.has(prior.rights)) throw new Error("This photograph is unavailable for reuse.");
      if (prior.rights === "fair-dealing" && basis.length < 5) throw new Error("Record why this photograph is needed in this follow-up.");
      media = prior;
    } else {
      if (!uploaded && (!suggestion?.imageUrl || suggestion.kind !== "web")) throw new Error("Choose a source photograph or an image file.");
      if (uploaded && file.size > 12 * 1024 * 1024) throw new Error("Choose a photograph smaller than 12 MB.");
      const rights = String(formData.get("rights") ?? "") as MediaAsset["rights"];
      const credit = String(formData.get("credit") ?? suggestion?.credit ?? "").trim().slice(0, 180);
      const altText = String(formData.get("altText") ?? suggestion?.altText ?? "").trim().slice(0, 250);
      const caption = String(formData.get("caption") ?? suggestion?.caption ?? "").trim().slice(0, 350);
      if (!clearableRights.has(rights) || basis.length < 5 || !credit || altText.length < 2) {
        throw new Error("Record the editorial-use basis, photographer or source credit, and descriptive alternative text.");
      }
      const enteredUrl = String(formData.get("imageSource") ?? "").trim();
      const sourceUrl = uploaded ? (enteredUrl ? assertPublicUrl(enteredUrl).href : session?.report?.submitted?.[0]?.url ?? null) : suggestion!.pageUrl;
      if (rights === "fair-dealing" && !sourceUrl) throw new Error("Enter the original source link to record a fair-dealing decision.");
      const bytes = uploaded ? Buffer.from(await file.arrayBuffer()) : await downloadPublicImage(suggestion!.imageUrl!);
      const processed = await processImage(bytes, Boolean(suggestion?.fromSubmittedSource || (uploaded && sourceUrl)));
      newMediaId = randomUUID();
      const stored = await storeProcessedImage(newMediaId, processed);
      const now = new Date().toISOString();
      media = await repo.createMedia({
        id: newMediaId, ...stored, mimeType: processed.original.mimeType, width: processed.width, height: processed.height,
        bytes: processed.original.bytes, altText, caption: caption || null, credit, creditUrl: sourceUrl, sourceUrl,
        rights, rightsNote: basis, eventDate: null, isPublic: false, publishedAt: null, uploadedBy: actor.id, createdAt: now, updatedAt: now,
      }, actor);
      recorded = true;
    }
    const body = formData.get("placement") === "body";
    if (body && article.featuredMediaId === media.id) throw new Error("This photograph is already featured.");
    const content = (article.contentJson.content ?? []).filter((node) => node.type !== "figure" || node.attrs?.mediaId !== media.id);
    const figure: RichTextNode = {
      type: "figure",
      attrs: { mediaId: media.id, src: "/media/" + (media.variants.hero?.path ?? ""), caption: media.caption, alt: media.altText, credit: media.credit, creditUrl: media.creditUrl },
    };
    await repo.updateArticle(articleId, {
      ...article, tagIds: await repo.listArticleTagIds(articleId),
      featuredMediaId: body ? article.featuredMediaId : media.id,
      ogMediaId: body ? article.seo.ogMediaId : media.id,
      seo: { ...article.seo, ogMediaId: body ? article.seo.ogMediaId : media.id },
      contentJson: { ...article.contentJson, content: body ? [...content, figure] : content },
    }, actor);
    await repo.logAudit({
      actorId: actor.id, actorEmail: actor.email, action: "publishing.source_photo_approved", entityType: "article", entityId: articleId,
      summary: "Editor recorded photograph credit and permission",
      metadata: { mediaId: media.id, sourceUrl: media.sourceUrl, imageUrl: uploaded || reuseId ? null : suggestion?.imageUrl, credit: media.credit, rights: media.rights, basis },
    });
    revalidatePath(page);
  } catch (error) {
    if (newMediaId && !recorded) await deleteMediaFiles(newMediaId).catch(() => undefined);
    redirect(page + "?error=" + encodeURIComponent(error instanceof Error ? error.message : "The photograph could not be attached. The draft was preserved."));
  }
  redirect(page);
}

async function getDraftStory(articleId: string) {
  const session = await findSessionByArticle(articleId);
  const index = session?.report?.drafts?.find((draft) => draft.articleId === articleId)?.storyIndex ?? 0;
  return { session, index, story: session?.report?.stories[index] };
}

export async function editStudioFollowUpAction(formData: FormData) {
  const actor = await requireActor();
  const id = String(formData.get("articleId") ?? "");
  const page = "/publishing/articles/" + encodeURIComponent(id);
  try {
    if (actor.role !== "admin" && actor.role !== "editor") throw new Error("Only editors and administrators can change a Studio draft.");
    const repo = await getRepository();
    const article = await repo.getArticleById(id);
    if (!article || !["draft", "review"].includes(article.status)) throw new Error("Open an unpublished draft first.");
    const { session, story, index } = await getDraftStory(id);
    const report = session?.report;
    if (!session || !report || !story) throw new Error("This draft has no saved research session.");
    const operation = String(formData.get("operation") ?? "");
    if (operation === "rewrite") {
      if (!report.submitted?.length) throw new Error("This draft has no submitted source to rewrite from.");
      await rewriteFromSource(actor, article, session, story);
    } else if (operation === "refresh-photos") {
      const originals = report.submitted ?? [];
      const refreshed = await Promise.all(originals.map(async (old) => {
        if (old.photos?.length) return old;
        const next = await retrieveSubmittedSource(old.originalUrl).catch(() => null);
        return next ? { ...old, photos: next.photos, attachmentPage: next.attachmentPage ?? old.attachmentPage } : old;
      }));
      const candidates = refreshed.flatMap((source) => source.photos ?? []).map((image) => ({
        ...image, kind: "web" as const, fromSubmittedSource: true, mediaId: null, rights: "unknown", rightsNote: null,
      }));
      const deduplicated = [...new Map(candidates.map((candidate) => [candidate.imageUrl, candidate])).values()];
      const stories = report.stories.map((entry, i) => i === index ? { ...entry, images: deduplicated } : entry);
      await updateSession(session.id, { report: { ...report, submitted: refreshed, stories } });
    } else if (operation === "add-earlier" || operation === "remove-earlier") {
      const related = story.coverage.slug ? await repo.getPublishedArticleBySlug(story.coverage.slug) : null;
      if (!related || related.id === id) throw new Error("The earlier article is unavailable.");
      const content = (article.contentJson.content ?? []).filter((entry) => !isEarlierCoverageParagraph(entry));
      if (operation === "add-earlier") content.push(earlierCoverageParagraph(related));
      await repo.updateArticle(id, { ...article, ogMediaId: article.seo.ogMediaId, tagIds: await repo.listArticleTagIds(id),
        contentJson: { ...article.contentJson, content } }, actor);
    } else {
      throw new Error("Choose a draft action.");
    }
    revalidatePath(page);
  } catch (error) {
    redirect(page + "?error=" + encodeURIComponent(error instanceof Error ? error.message : "The draft was preserved."));
  }
  redirect(page);
}
