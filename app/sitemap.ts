import type { MetadataRoute } from "next";

import { getRepository } from "@/lib/data";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const repo = await getRepository();
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "hourly", priority: 1 },
    { url: absoluteUrl("/latest"), changeFrequency: "hourly", priority: 0.9 },
    { url: absoluteUrl("/about"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
  ];

  try {
    const [articles, categories, authors] = await Promise.all([
      repo.listPublishedSlugs(),
      repo.listCategories(),
      repo.listAuthors(),
    ]);

    for (const category of categories.filter(({ slug }) => slug !== "latest-news")) {
      entries.push({
        url: absoluteUrl(`/section/${category.slug}`),
        changeFrequency: "daily",
        priority: 0.7,
      });
    }

    for (const author of authors) {
      entries.push({ url: absoluteUrl(`/author/${author.slug}`), changeFrequency: "weekly", priority: 0.5 });
    }

    for (const article of articles) {
      entries.push({
        url: absoluteUrl(`/news/${article.slug}`),
        lastModified: new Date(article.updatedAt),
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  } catch (error) {
    console.error("[sitemap] failed to load entries", error);
  }

  return entries;
}
