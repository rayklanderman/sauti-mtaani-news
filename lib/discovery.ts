import { resolveArticleCanonical, publicMediaVariant, type CanonicalArticle } from "@/lib/article-seo";
import type { DiscoveryArticle, NewsRepository } from "@/lib/data/types";
import { absoluteUrl, canonicalUrl, SITE } from "@/lib/site";
import type { ArticleView } from "@/lib/types";

const SITE_NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";
const NEWS_NAMESPACE = "http://www.google.com/schemas/sitemap-news/0.9";
const SITEMAP_BYTE_LIMIT = 50 * 1024 * 1024;
const TWO_DAYS = 48 * 60 * 60 * 1000;
const XML_START = '<?xml version="1.0" encoding="UTF-8"?>\n';

export function xmlText(value: string): string {
  return value
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function partitionSitemap(entries: string[], maxEntries: number, wrapperBytes: number, maxBytes = SITEMAP_BYTE_LIMIT) {
  const parts: string[][] = [[]];
  let bytes = wrapperBytes;
  for (const entry of entries) {
    const entryBytes = Buffer.byteLength(entry);
    if (entryBytes + wrapperBytes > maxBytes) throw new Error("A sitemap entry exceeds the document limit.");
    let part = parts[parts.length - 1]!;
    if (part.length >= maxEntries || bytes + entryBytes > maxBytes) {
      part = [];
      parts.push(part);
      bytes = wrapperBytes;
    }
    part.push(entry);
    bytes += entryBytes;
  }
  return parts;
}

function finder(repo: NewsRepository, asOf: string, articles: DiscoveryArticle[] = []) {
  const known = new Map<string, Promise<CanonicalArticle | null>>(articles.map((article) => [article.slug, Promise.resolve(article)]));
  return (slug: string) => {
    const cached = known.get(slug);
    if (cached) return cached;
    const pending = repo.getPublishedArticleBySlug(slug).then((article) => article?.publishedAt && Date.parse(article.publishedAt) <= Date.parse(asOf) ? article : null);
    known.set(slug, pending);
    return pending;
  };
}

async function readDiscovery(repo: NewsRepository, asOf: string, since?: string): Promise<DiscoveryArticle[]> {
  const articles: DiscoveryArticle[] = [];
  let after: DiscoveryArticle | undefined;
  for (;;) {
    const batch = await repo.listDiscoveryArticles({ asOf, since, after, includeTags: !since });
    if (!batch.length) return articles;
    const next = batch[batch.length - 1]!;
    if (next.id === after?.id) throw new Error("Discovery pagination did not advance.");
    articles.push(...batch);
    after = next;
  }
}

function entry(url: string, extensions = ""): string {
  return "<url><loc>" + xmlText(url) + "</loc>" + extensions + "</url>\n";
}

function sitemapDate(value: string | null) {
  return value ? "<lastmod>" + xmlText(new Date(value).toISOString()) + "</lastmod>" : "";
}

export async function sitemapResponse(repo: NewsRepository, news: boolean, file?: string, now = new Date()) {
  const prefix = news ? "/news-sitemap" : "/sitemap";
  const asOf = now.toISOString();
  const since = news ? new Date(now.getTime() - TWO_DAYS).toISOString() : undefined;
  const articles = await readDiscovery(repo, asOf, since);
  const find = finder(repo, asOf, articles);
  const entries = new Map<string, string>();
  if (!news) {
    for (const path of ["/", "/latest", "/about", "/privacy"]) {
      const url = canonicalUrl(path);
      entries.set(url, entry(url));
    }
  }

  for (const article of articles) {
    if (article.seo.noindex) continue;
    const canonical = await resolveArticleCanonical(article, find);
    if (canonical.reason === "consolidated" || entries.has(canonical.url)) continue;
    const detail = news
      ? "<news:news><news:publication><news:name>" + xmlText(SITE.publisher.name) + "</news:name>"
        + "<news:language>en</news:language></news:publication>"
        + "<news:publication_date>" + xmlText(new Date(article.publishedAt).toISOString()) + "</news:publication_date>"
        + "<news:title>" + xmlText(article.headline) + "</news:title></news:news>"
      : sitemapDate(article.editorialModifiedAt);
    entries.set(canonical.url, entry(canonical.url, detail));
  }

  if (!news) {
    // An archive is populated when it has at least one publicly readable story.
    const sections = new Set(articles.flatMap(({ categoryId, secondaryCategoryIds }) => [categoryId, ...secondaryCategoryIds]));
    const bylines = new Set(articles.map(({ authorId }) => authorId));
    const topics = new Set(articles.flatMap(({ tagIds }) => tagIds));
    const [categories, authors, tags] = await Promise.all([repo.listCategories(), repo.listAuthors(), repo.listTags()]);
    for (const path of [
      ...categories.filter(({ id, slug }) => sections.has(id) && slug !== "latest-news").map(({ slug }) => "/section/" + slug),
      ...authors.filter(({ id, isActive }) => isActive && bylines.has(id)).map(({ slug }) => "/author/" + slug),
      ...tags.filter(({ id }) => topics.has(id)).map(({ slug }) => "/tag/" + slug),
    ]) {
      const url = canonicalUrl(path);
      entries.set(url, entry(url));
    }
  }

  const opening = XML_START + '<urlset xmlns="' + SITE_NAMESPACE + '"' + (news ? ' xmlns:news="' + NEWS_NAMESPACE + '"' : "") + ">\n";
  const closing = "</urlset>";
  const parts = partitionSitemap([...entries.values()], news ? 1000 : 50_000, Buffer.byteLength(opening + closing));
  if (file) {
    const match = /^([1-9]\d*)\.xml$/.exec(file);
    const part = match ? parts[Number(match[1]) - 1] : undefined;
    return part && parts.length > 1 ? xmlResponse(opening + part.join("") + closing) : new Response("Not found", { status: 404 });
  }
  if (parts.length === 1) return xmlResponse(opening + parts[0]!.join("") + closing);

  const indexOpen = XML_START + '<sitemapindex xmlns="' + SITE_NAMESPACE + '">\n';
  const indexClose = "</sitemapindex>";
  const locations = parts.map((_, index) => "<sitemap><loc>" + xmlText(absoluteUrl(prefix + "-" + (index + 1) + ".xml")) + "</loc></sitemap>\n");
  if (partitionSitemap(locations, 50_000, Buffer.byteLength(indexOpen + indexClose)).length !== 1) {
    throw new Error("Sitemap index exceeds the document limit.");
  }
  return xmlResponse(indexOpen + locations.join("") + indexClose);
}

export async function rssResponse(repo: NewsRepository, now = new Date()) {
  const asOf = now.toISOString();
  const find = finder(repo, asOf);
  const selected = new Map<string, ArticleView>();
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages && selected.size < 40) {
    const result = await repo.listPublishedArticles({ page, perPage: 40, order: "newest", asOf });
    totalPages = result.totalPages;
    for (const article of result.items) {
      if (selected.size === 40) break;
      if (!article.publishedAt || article.seo.noindex) continue;
      const resolved = await resolveArticleCanonical(article, find);
      if (resolved.reason !== "consolidated") selected.set(resolved.url, article);
    }
    page += 1;
  }

  const updated = [...selected.values()].reduce((latest, article) => Math.max(
    latest, Date.parse(article.publishedAt!), article.editorialModifiedAt ? Date.parse(article.editorialModifiedAt) : 0,
  ), 0);
  const items = [...selected].map(([url, article]) => {
    const image = publicMediaVariant(article.featuredMedia, "og") ?? publicMediaVariant(article.featuredMedia, "hero");
    return [
      "<item>",
      "<title>" + xmlText(article.headline) + "</title>",
      "<link>" + xmlText(url) + "</link>",
      '<guid isPermaLink="false">urn:uuid:' + xmlText(article.id) + "</guid>",
      "<pubDate>" + new Date(article.publishedAt!).toUTCString() + "</pubDate>",
      "<description>" + xmlText(article.standfirst ?? article.seo.description ?? "") + "</description>",
      "<category>" + xmlText(article.category.name) + "</category>",
      image ? '<enclosure url="' + xmlText(image.url) + '" type="' + xmlText(image.mimeType) + '" length="' + image.bytes + '"/>' : "",
      "<content:encoded>" + xmlText(article.contentHtml) + "</content:encoded>",
      "</item>",
    ].join("\n");
  });

  return xmlResponse([
    XML_START + '<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">',
    "<channel>",
    "<title>" + xmlText(SITE.name) + "</title>",
    "<link>" + xmlText(canonicalUrl("/")) + "</link>",
    "<description>" + xmlText(SITE.description) + "</description>",
    "<language>en</language>",
    updated ? "<lastBuildDate>" + new Date(updated).toUTCString() + "</lastBuildDate>" : "",
    '<atom:link href="' + xmlText(absoluteUrl("/rss.xml")) + '" rel="self" type="application/rss+xml"/>',
    ...items,
    "</channel></rss>",
  ].join("\n"), "application/rss+xml");
}

function xmlResponse(document: string, type = "application/xml") {
  return new Response(document, { headers: { "Content-Type": type + "; charset=utf-8" } });
}
