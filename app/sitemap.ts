import type { MetadataRoute } from "next";

import { getRepository } from "@/lib/data";
import { absoluteUrl, canonicalUrl } from "@/lib/site";

export const revalidate = 3600;

/**
 * General sitemap: public, indexable, canonical URLs only.
 * Excludes drafts, scheduled/future stories, archived articles, noindex
 * targets, errors, obsolete redirects, duplicate section paths and private
 * routes. Empty author/tag/section archives are omitted until they have
 * published articles. Every URL is unique and ordered deterministically by
 * last modified time so the repository's implicit row limit cannot truncate
 * the list.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const repo = await getRepository();
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified: new Date() },
    { url: absoluteUrl("/latest"), lastModified: new Date() },
    { url: absoluteUrl("/about"), lastModified: new Date() },
    { url: absoluteUrl("/privacy"), lastModified: new Date() },
  ];

  const seen = new Set<string>(entries.map((e) => e.url));

  try {
    // Paginate through every published article so an implicit API row limit
    // cannot truncate the sitemap. Order deterministically by updatedAt.
    let page = 1;
    const perPage = 100;
    let totalPages = 1;
    const sectionIds = new Set<string>();
    const authorIds = new Set<string>();

    while (page <= totalPages) {
      const { items, totalPages: fetchedTotal } = await repo.listPublishedArticles({
        page,
        perPage,
        order: "newest",
      });
      totalPages = fetchedTotal;

      for (const article of items) {
        sectionIds.add(article.categoryId);
        if (article.authorId) authorIds.add(article.authorId);

        // Respect editor noindex and skip stories without a publish date.
        if (article.seo.noindex || !article.publishedAt) continue;
        const url = canonicalUrl(`/news/${article.slug}`);
        if (seen.has(url)) continue;
        seen.add(url);
        entries.push({
          url,
          lastModified: new Date(article.updatedAt),
        });
      }

      page += 1;
    }

    const [categories, authors] = await Promise.all([repo.listCategories(), repo.listAuthors()]);

    for (const category of categories) {
      if (!sectionIds.has(category.id)) continue;
      const url = absoluteUrl(`/section/${category.slug}`);
      if (!seen.has(url)) {
        seen.add(url);
        entries.push({ url, lastModified: new Date(category.updatedAt) });
      }
    }

    for (const author of authors) {
      if (!author.isActive || !authorIds.has(author.id)) continue;
      const url = absoluteUrl(`/author/${author.slug}`);
      if (!seen.has(url)) {
        seen.add(url);
        entries.push({ url, lastModified: new Date(author.updatedAt) });
      }
    }
  } catch (error) {
    console.error("[sitemap] failed to load entries", error);
  }

  return entries;
}
