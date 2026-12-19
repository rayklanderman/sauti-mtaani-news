import { getRepository } from "@/lib/data";
import { absoluteUrl, SITE } from "@/lib/site";

export const revalidate = 300;

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Google News sitemap: published within the preceding two days, max 1000 URLs.
 * Language is `en` per Google News format while the regional locale (`en-KE`)
 * is kept elsewhere. Fetches through every repository page so the implicit
 * row limit cannot exclude fresh articles, applies eligibility before
 * truncation, and returns valid XML when there are no fresh articles. An
 * upstream failure surfaces as an error response rather than a misleading
 * empty sitemap.
 */
export async function GET() {
  const repo = await getRepository();
  const since = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

  let items: Awaited<ReturnType<typeof repo.listPublishedArticles>>["items"];
  try {
    const collected: typeof items = [];
    let page = 1;
    const perPage = 100;
    let totalPages = 1;
    while (page <= totalPages) {
      const { items: pageItems, totalPages: fetchedTotal } = await repo.listPublishedArticles({
        page,
        perPage,
        order: "newest",
        since,
      });
      totalPages = fetchedTotal;
      collected.push(...pageItems);
      page += 1;
    }
    items = collected;
  } catch (error) {
    console.error("[news-sitemap] upstream fetch failed", error);
    return new Response("News sitemap unavailable", { status: 500 });
  }

  const urls = items
    .filter((article) => Boolean(article.publishedAt) && !article.seo.noindex)
    .slice(0, 1000)
    .map((article) => {
      const url = absoluteUrl(`/news/${article.slug}`);
      return [
        "<url>",
        `<loc>${esc(url)}</loc>`,
        "<news:news>",
        "<news:publication>",
        `<news:name>${esc(SITE.publisher.name)}</news:name>`,
        `<news:language>en</news:language>`,
        "</news:publication>",
        `<news:publication_date>${esc(article.publishedAt as string)}</news:publication_date>`,
        `<news:title>${esc(article.headline)}</news:title>`,
        "</news:news>",
        "</url>",
      ].join("");
    })
    .join("");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${urls}
</urlset>`;

  return new Response(xml, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=300",
    },
  });
}
