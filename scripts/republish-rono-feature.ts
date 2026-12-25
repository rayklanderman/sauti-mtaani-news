import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { deriveContent } from "@/lib/articles/derive";
import { getScriptRepository, resolveDataSource } from "@/lib/data";
import type { Actor, ArticleInput } from "@/lib/data/types";
import { serverEnv } from "@/lib/env.server";
import { processImage } from "@/lib/media/process";
import { storeProcessedImage } from "@/lib/media/storage";
import { collectMediaIds, publishMediaAssets, validateForPublication } from "@/lib/publishing";
import type { MediaAsset, RichTextDoc } from "@/lib/types";
import { richTextSchema } from "@/lib/validation/schemas";

const articleId = "b344b031-0c74-420e-8daa-5b3ef7dd0fa0";
const slug = "esther-passaris-builds-home-elias-kibet-rono-family-kericho";
const publisher: Actor = { id: null, email: null, role: "editor" };
const directory = join(process.cwd(), "content", "releases", "rono-revision");
const rightsBasis = "Newsroom-authorised, article-specific use of the credited photographs to report on the family’s housing project, visit or handover.";

type Photo = { id: string } & Partial<{
  file: string;
  credit: string;
  creditUrl: string;
  altText: string;
  caption: string;
  eventDate: string | null;
}>;
type Revision = {
  headline: string;
  standfirst: string;
  seoTitle: string;
  seoDescription: string;
  feature: string;
  photos: Photo[];
  contentJson: RichTextDoc;
};

async function main() {
  const checkOnly = process.argv.includes("--check");
  if (!checkOnly && process.env.VERCEL_ENV !== "production") return;
  if (!checkOnly && process.env.VERCEL_GIT_COMMIT_REF !== "main") throw new Error("This revision expects GitHub main.");

  const release = JSON.parse(await readFile(join(directory, "article.json"), "utf8")) as Revision;
  richTextSchema.parse(release.contentJson);
  const content = release.contentJson.content;
  const figures = content.filter((node) => node.type === "figure");
  const videos = content.filter((node) => node.type === "embed" && node.attrs?.provider === "youtube");
  if (!release.headline || !release.standfirst || figures.length !== 3 || new Set(figures.map((node) => node.attrs?.mediaId)).size !== 3
    || !release.photos.some((photo) => photo.id === release.feature)
    || figures.some((node) => node.attrs?.mediaId === release.feature)
    || content.some((node) => node.type === "evidenceCard" || node.type === "table")
    || content.filter((node) => node.type === "embed" && node.attrs?.showOriginal === true).length !== 2
    || videos[0]?.attrs?.url !== "https://www.youtube-nocookie.com/embed/E4gZ0OgLbTE?start=2375"
    || videos[1]?.attrs?.url !== "https://www.youtube-nocookie.com/embed/wRQHvW9zeB0" || videos.length !== 2) {
    throw new Error("The revision is missing required copy, images or chaptered videos.");
  }

  if (checkOnly) {
    for (const photo of release.photos) {
      if (photo.file) await processImage(await readFile(join(directory, photo.file)), photo.id === release.feature);
    }
    console.log("Checked the editorial revision, four distinct photographs and both video embeds.");
    return;
  }

  if (resolveDataSource() !== "supabase" || !serverEnv.supabaseUrl
    || new URL(serverEnv.supabaseUrl).hostname !== "tdslxshxvcmxsbgnrjkk.supabase.co") {
    throw new Error("The production news database is unavailable for this release.");
  }

  const repo = getScriptRepository();
  const current = await repo.getArticleById(articleId);
  if (!current || current.slug !== slug || current.status !== "published" || !current.publishedAt) {
    throw new Error("The original published article is missing or has changed identity.");
  }
  if (current.headline === release.headline && current.featuredMediaId === release.feature) {
    console.log("The requested revision is already published.");
    return;
  }

  const assets = new Map<string, MediaAsset>();
  for (const photo of release.photos) {
    let asset = await repo.getMedia(photo.id);
    if (asset && photo.file && (asset.creditUrl !== photo.creditUrl || asset.rights !== "fair-dealing")) {
      throw new Error("An unrelated asset occupies a release media identifier.");
    }
    if (!asset) {
      if (!photo.file || !photo.altText || !photo.credit || !photo.creditUrl || !photo.caption) {
        throw new Error("A required photograph is missing its editorial record.");
      }
      const processed = await processImage(await readFile(join(directory, photo.file)), photo.id === release.feature);
      const stored = await storeProcessedImage(photo.id, processed);
      const timestamp = new Date().toISOString();
      asset = await repo.createMedia({
        ...stored, id: photo.id, mimeType: processed.original.mimeType, bytes: processed.original.bytes,
        width: processed.width, height: processed.height, credit: photo.credit, creditUrl: photo.creditUrl,
        sourceUrl: photo.creditUrl, altText: photo.altText, caption: photo.caption, eventDate: photo.eventDate ?? null,
        rights: "fair-dealing", rightsNote: rightsBasis, uploadedBy: null,
        isPublic: false, publishedAt: null, createdAt: timestamp, updatedAt: timestamp,
      }, publisher);
    }
    assets.set(asset.id, asset);
    if (asset.rights === "fair-dealing" && !(await repo.listAudit(1, { articleId, mediaId: asset.id })).length) {
      await repo.logAudit({
        actorId: null, actorEmail: null, action: "publishing.source_photo_approved",
        entityType: "article", entityId: articleId, summary: "Newsroom-approved photograph for the updated feature",
        metadata: { mediaId: asset.id, rights: asset.rights, basis: rightsBasis, sourceUrl: asset.sourceUrl },
      });
    }
  }

  const contentJson: RichTextDoc = { type: "doc", content: content.map((node) => {
    if (node.type !== "figure") return node;
    const asset = assets.get(String(node.attrs?.mediaId));
    if (!asset?.variants.hero) throw new Error("The article figure has no CMS image rendition.");
    const variants = [asset.variants.thumb, asset.variants.medium, asset.variants.hero].filter((variant) => Boolean(variant));
    const sizes = Array.from(new Map(variants.map((variant) => [variant!.width, variant!])).values());
    return { type: "figure", attrs: {
      mediaId: asset.id, src: "/media/" + asset.variants.hero.path,
      srcSet: sizes.map((variant) => "/media/" + variant.path + " " + variant.width + "w").join(", "),
      alt: asset.altText, caption: asset.caption, credit: asset.credit, creditUrl: asset.creditUrl,
      width: asset.variants.hero.width, height: asset.variants.hero.height,
    } };
  }) };
  const input: ArticleInput = {
    slug: current.slug, categoryId: current.categoryId, secondaryCategoryIds: current.secondaryCategoryIds,
    authorId: current.authorId, scheduledFor: current.scheduledFor, editorialDisclosure: current.editorialDisclosure,
    correctionNote: current.correctionNote, importSourceUrl: current.importSourceUrl,
    headline: release.headline, standfirst: release.standfirst, contentJson,
    featuredMediaId: release.feature, ogMediaId: release.feature,
    seo: { ...current.seo, title: release.seoTitle, description: release.seoDescription, ogMediaId: release.feature },
    tagIds: await repo.listArticleTagIds(articleId),
    isFeatured: true, isEditorsPick: true, isBreakingCandidate: current.isBreakingCandidate,
  };
  const proposed = { ...current, ...input, ...deriveContent(contentJson) };
  const validation = await validateForPublication(proposed, repo);
  if (validation.blocking.length) throw new Error(validation.blocking.join(" "));
  await publishMediaAssets(collectMediaIds(proposed), articleId);

  const unchanged = await repo.getArticleById(articleId);
  if (!unchanged || unchanged.editorialModifiedAt !== current.editorialModifiedAt || unchanged.status !== "published") {
    throw new Error("An editor changed this article during the release. The live revision was left intact.");
  }
  const updated = await repo.updateArticle(articleId, input, publisher);
  if (updated.status !== "published" || updated.publishedAt !== current.publishedAt || updated.slug !== current.slug) {
    throw new Error("The repository did not preserve the original publication identity.");
  }
  await repo.logAudit({
    actorId: null, actorEmail: null, action: "article.publish", entityType: "article", entityId: articleId,
    summary: "Republished the Rono family home feature with revised reporting, photographs and evidence",
    metadata: { slug, previousPublishedAt: current.publishedAt, warnings: validation.warnings },
  });
  console.log("Updated the published Rono feature while preserving its original publication date.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
