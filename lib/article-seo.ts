import { createHash } from "node:crypto";

import { mediaUrlFor } from "@/lib/content/media-url";
import { absoluteUrl, canonicalArticleSlug, canonicalUrl, SITE } from "@/lib/site";
import type { Article, ArticleView, MediaAsset } from "@/lib/types";

export type CanonicalArticle = Pick<Article, "slug"> & { seo: Pick<Article["seo"], "canonicalUrl" | "noindex"> };

export async function resolveArticleCanonical(
  article: CanonicalArticle,
  findPublished: (slug: string) => Promise<CanonicalArticle | null>,
) {
  const self = canonicalUrl("/news/" + article.slug);
  const override = article.seo.canonicalUrl?.trim();
  if (!override) return { url: self, reason: "self" } as const;

  const slug = canonicalArticleSlug(override);
  if (!slug) return { url: self, reason: "invalid" } as const;
  if (slug === article.slug) return { url: self, reason: "self" } as const;

  const target = await findPublished(slug);
  if (!target || target.slug !== slug || target.seo.noindex) {
    return { url: self, reason: "unavailable" } as const;
  }
  const nextSlug = canonicalArticleSlug(target.seo.canonicalUrl);
  if (nextSlug && nextSlug !== target.slug) return { url: self, reason: "chain" } as const;
  return { url: canonicalUrl("/news/" + slug), reason: "consolidated" } as const;
}

export function articleTextMetadata(article: Pick<Article, "headline" | "standfirst" | "plainText" | "seo">) {
  return {
    title: article.seo.title?.trim() || article.headline,
    description: article.seo.description?.trim() || article.standfirst?.trim() || article.plainText.trim().slice(0, 160) || SITE.description,
  };
}

export function publicMediaVariant(asset: MediaAsset | null, name: "hero" | "medium" | "og") {
  const variant = asset?.isPublic ? asset.variants[name] : undefined;
  if (!asset || !variant || !variant.path.startsWith(asset.id + "/") || !variant.mimeType.startsWith("image/")) return null;
  if (variant.width <= 0 || variant.height <= 0 || variant.bytes <= 0) return null;
  return { ...variant, url: absoluteUrl(mediaUrlFor(variant, asset.storagePath)), alt: asset.altText };
}

export function editorialImages(article: ArticleView) {
  const variants = [publicMediaVariant(article.featuredMedia, "hero"), publicMediaVariant(article.featuredMedia, "og"), publicMediaVariant(article.featuredMedia, "medium")];
  const shapes = new Set<string>();
  return variants.flatMap((image) => {
    if (!image) return [];
    const shape = (image.width / image.height).toFixed(1);
    if (shapes.has(shape)) return [];
    shapes.add(shape);
    return [{ "@type": "ImageObject", url: image.url, width: image.width, height: image.height, caption: image.alt }];
  });
}

export function previewImage(article: ArticleView) {
  for (const asset of [article.ogMedia, article.featuredMedia]) {
    const image = publicMediaVariant(asset, "og");
    if (image?.width === 1200 && image.height === 630) return { ...image, alt: image.alt.trim() || article.headline };
  }

  const version = createHash("sha256").update(JSON.stringify([article.headline, article.category.name])).digest("hex").slice(0, 16);
  return {
    url: absoluteUrl("/og/" + article.slug + "?v=" + version),
    width: 1200,
    height: 630,
    mimeType: "image/png",
    alt: article.headline,
  };
}
