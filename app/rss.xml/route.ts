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

export async function GET() {
  const repo = await getRepository();
  const articles = await repo.listPublishedArticles({ perPage: 40 });

  const items = articles.items
    .map((article) => {
      const url = absoluteUrl(`/news/${article.slug}`);
      const image = article.featuredMedia?.variants.og ?? article.featuredMedia?.variants.hero;
      return [
        "<item>",
        `<title>${esc(article.headline)}</title>`,
        `<link>${esc(url)}</link>`,
        `<guid isPermaLink="true">${esc(url)}</guid>`,
        `<pubDate>${new Date(article.publishedAt ?? article.createdAt).toUTCString()}</pubDate>`,
        `<description>${esc(article.standfirst ?? article.seo.description ?? "")}</description>`,
        `<category>${esc(article.category.name)}</category>`,
        image ? `<enclosure url="${esc(absoluteUrl(`/media/${image.path}`))}" type="${esc(image.mimeType)}" length="${image.bytes}" />` : "",
        `<content:encoded><![CDATA[${article.contentHtml}]]></content:encoded>`,
        "</item>",
      ]
        .filter(Boolean)
        .join("");
    })
    .join("");

  const xml = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(SITE.name)}</title>
<link>${esc(absoluteUrl("/"))}</link>
<description>${esc(SITE.description)}</description>
<language>en-ke</language>
<lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
<atom:link href="${esc(absoluteUrl("/rss.xml"))}" rel="self" type="application/rss+xml" />
${items}
</channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "content-type": "application/rss+xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=300",
    },
  });
}
