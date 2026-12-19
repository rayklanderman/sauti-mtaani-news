"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { findSessionByArticle } from "@/lib/ai/store";
import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { downloadPublicImage } from "@/lib/media/public-image";
import { processImage } from "@/lib/media/process";
import { deleteMediaFiles, storeProcessedImage } from "@/lib/media/storage";
import type { MediaAsset, RichTextNode } from "@/lib/types";

const clearableRights = new Set<MediaAsset["rights"]>(["owned", "licensed", "cc-by", "public-domain"]);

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

    const session = await findSessionByArticle(articleId).catch(() => null);
    const storyIndex = session?.report?.drafts?.find((draft) => draft.articleId === articleId)?.storyIndex ?? 0;
    const selected = Number(formData.get("candidate") ?? -1);
    const suggestion = session?.report?.stories[storyIndex]?.images[selected];
    const file = formData.get("photoFile");
    const uploaded = file instanceof File && file.size > 0;
    if (!uploaded && (!suggestion?.imageUrl || suggestion.kind !== "web")) throw new Error("Choose a source photograph or an image file.");
    if (uploaded && file.size > 12 * 1024 * 1024) throw new Error("Choose a photograph smaller than 12 MB.");

    const rights = String(formData.get("rights") ?? "") as MediaAsset["rights"];
    const basis = String(formData.get("rightsBasis") ?? "").trim().slice(0, 800);
    const credit = String(formData.get("credit") ?? suggestion?.credit ?? "").trim().slice(0, 180);
    const altText = String(formData.get("altText") ?? suggestion?.altText ?? "").trim().slice(0, 250);
    const caption = String(formData.get("caption") ?? suggestion?.caption ?? "").trim().slice(0, 350);
    if (!clearableRights.has(rights) || basis.length < 5 || !credit || altText.length < 2) {
      throw new Error("Record the publication permission, photographer or source credit, and descriptive alternative text.");
    }

    const sourceUrl = uploaded ? null : suggestion!.pageUrl;
    const processed = await processImage(uploaded ? Buffer.from(await file.arrayBuffer()) : await downloadPublicImage(suggestion!.imageUrl!));
    newMediaId = randomUUID();
    const stored = await storeProcessedImage(newMediaId, processed);
    const now = new Date().toISOString();
    const media = await repo.createMedia({
      id: newMediaId, ...stored, mimeType: processed.original.mimeType, width: processed.width, height: processed.height,
      bytes: processed.original.bytes, altText, caption: caption || null, credit, creditUrl: sourceUrl, sourceUrl,
      rights, rightsNote: basis, eventDate: null, isPublic: false, publishedAt: null, uploadedBy: actor.id, createdAt: now, updatedAt: now,
    }, actor);
    recorded = true;

    const body = formData.get("placement") === "body";
    const figure: RichTextNode = {
      type: "figure",
      attrs: { mediaId: media.id, src: "/media/" + (media.variants.hero?.path ?? ""), caption: media.caption, alt: media.altText, credit, creditUrl: sourceUrl },
    };
    await repo.updateArticle(articleId, {
      ...article, tagIds: await repo.listArticleTagIds(articleId),
      featuredMediaId: body ? article.featuredMediaId : media.id,
      ogMediaId: body ? article.seo.ogMediaId : media.id,
      seo: { ...article.seo, ogMediaId: body ? article.seo.ogMediaId : media.id },
      contentJson: body ? { ...article.contentJson, content: [...(article.contentJson.content ?? []), figure] } : article.contentJson,
    }, actor);
    await repo.logAudit({
      actorId: actor.id, actorEmail: actor.email, action: "publishing.source_photo_approved", entityType: "article", entityId: articleId,
      summary: "Editor recorded photograph credit and permission",
      metadata: { mediaId: media.id, sourceUrl, imageUrl: uploaded ? null : suggestion!.imageUrl, credit, rights, basis },
    });
    revalidatePath(page);
  } catch (error) {
    if (newMediaId && !recorded) await deleteMediaFiles(newMediaId).catch(() => undefined);
    redirect(page + "?error=" + encodeURIComponent(error instanceof Error ? error.message : "The photograph could not be attached. The draft was preserved."));
  }
  redirect(page);
}
