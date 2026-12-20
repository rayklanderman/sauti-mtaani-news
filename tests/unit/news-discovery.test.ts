import { load } from "cheerio";
import { describe, expect, it } from "vitest";

import { resolveArticleCanonical } from "@/lib/article-seo";
import type { DiscoveryArticle, NewsRepository } from "@/lib/data/types";
import { partitionSitemap, rssResponse, sitemapResponse, xmlText } from "@/lib/discovery";
import { nairobiWallTime, parseNairobiWallTime } from "@/lib/schedule";
import { absoluteUrl, publicEditorialEmail } from "@/lib/site";
import type { ArticleView } from "@/lib/types";

const NOW = new Date("2026-12-20T00:00:00.000Z");
const PUBLISHED = "2026-12-19T08:00:00.000Z";

function candidate(number: number, options: Partial<DiscoveryArticle> = {}): DiscoveryArticle {
  return {
    id: String(number).padStart(4, "0"), slug: "story-" + number, headline: "Story " + number,
    publishedAt: PUBLISHED, editorialModifiedAt: null,
    seo: { canonicalUrl: null, noindex: false },
    categoryId: "primary", secondaryCategoryIds: ["secondary"], authorId: null, tagIds: ["topic"],
    ...options,
  };
}

function repoWith(stories: DiscoveryArticle[]) {
  return {
    listDiscoveryArticles: async ({ asOf, since, after }: Parameters<NewsRepository["listDiscoveryArticles"]>[0]) => stories
      .filter(({ publishedAt }) => publishedAt <= asOf && (!since || publishedAt >= since))
      .filter(({ id, publishedAt }) => !after || publishedAt < after.publishedAt || (publishedAt === after.publishedAt && id < after.id))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id)).slice(0, 12),
    getPublishedArticleBySlug: async (slug: string) => stories.find((story) => story.slug === slug) ?? null,
    listCategories: async () => [{ id: "primary", slug: "latest-news" }, { id: "secondary", slug: "development" }],
    listAuthors: async () => [],
    listTags: async () => [{ id: "topic", slug: "nairobi" }],
  } as unknown as NewsRepository;
}

describe("public discovery", () => {
  it("cleans a working canonical, excludes chains and propagates lookup errors", async () => {
    const original = candidate(1, { seo: { noindex: false, canonicalUrl: absoluteUrl("/news/story-2/?utm_source=one#p") } });
    const target = candidate(2);
    expect(await resolveArticleCanonical(original, async () => target)).toEqual({
      url: absoluteUrl("/news/story-2"), reason: "consolidated",
    });
    expect((await resolveArticleCanonical(original, async () => null)).reason).toBe("unavailable");
    expect((await resolveArticleCanonical(original, async () => ({ ...target, seo: { ...target.seo, noindex: true } }))).reason).toBe("unavailable");
    const chain = { ...target, seo: { ...target.seo, canonicalUrl: absoluteUrl("/news/story-1") } };
    expect((await resolveArticleCanonical(original, async () => chain)).reason).toBe("chain");
    await expect(resolveArticleCanonical(original, async () => { throw new Error("offline"); })).rejects.toThrow("offline");
  });

  it("fills RSS after identity and noindex filtering and preserves literal XML-sensitive content", async () => {
    const articles = Array.from({ length: 42 }, (_, i): ArticleView & DiscoveryArticle => {
      const article = candidate(i + 1);
      return {
        ...article, standfirst: "A & B", contentHtml: "<p>Unicode 🇰🇪 and ]]> and \u0001</p>",
        category: { id: "primary", slug: "nairobi", name: "Nairobi" }, featuredMedia: null, ogMedia: null,
        seo: { ...article.seo, title: null, description: null, ogMediaId: null, noindex: i === 0, canonicalUrl: i === 1 ? absoluteUrl("/news/story-3") : null },
        author: null, tags: [], editorialDisclosure: null, featuredMediaId: null, status: "published",
        contentJson: { type: "doc", content: [] }, plainText: "fixture", readingMinutes: 1, isFeatured: false,
        isEditorsPick: false, isBreakingCandidate: false, correctionNote: null, correctedAt: null,
        importSourceUrl: null, viewCount: 0, scheduledFor: null, createdBy: null, updatedBy: null,
        createdAt: PUBLISHED, updatedAt: PUBLISHED,
      };
    });
    const repo = repoWith(articles);
    repo.listPublishedArticles = async ({ page = 1, perPage = 40 }) => ({
      items: articles.slice((page - 1) * perPage, page * perPage), total: articles.length, totalPages: 2, page, perPage,
    });
    const response = await rssResponse(repo, NOW);
    const document = await response.text();
    const xml = load(document, { xml: true });
    const items = xml("item").toArray();
    expect(items).toHaveLength(40);
    expect(xml(items[0]!).find("link").text()).toBe(absoluteUrl("/news/story-3"));
    expect(xml(items[39]!).find("link").text()).toBe(absoluteUrl("/news/story-42"));
    expect(xml(items[0]!).find("guid").text()).toBe("urn:uuid:0003");
    expect(xml(items[0]!).find("content\\:encoded").text()).toBe("<p>Unicode 🇰🇪 and ]]> and </p>");
    expect(xmlText("]]>")).toBe("]]&gt;");
  });

  it("includes populated topics and secondary sections, drops redirects, and fails the whole sitemap on a later error", async () => {
    const articles = Array.from({ length: 15 }, (_, index) => candidate(index + 1));
    const repo = repoWith(articles);
    const result = load(await (await sitemapResponse(repo, false, undefined, NOW)).text(), { xml: true });
    const locations = result("loc").toArray().map((node) => result(node).text());
    expect(locations).toContain(absoluteUrl("/tag/nairobi"));
    expect(locations).toContain(absoluteUrl("/section/development"));
    expect(locations).not.toContain(absoluteUrl("/section/latest-news"));
    expect(locations).toContain(absoluteUrl("/news/story-1"));
    expect(new Set(locations).size).toBe(locations.length);
    const list = repo.listDiscoveryArticles;
    repo.listDiscoveryArticles = async (query) => {
      if (query.after) throw new Error("page two unavailable");
      return list(query);
    };
    await expect(sitemapResponse(repo, false, undefined, NOW)).rejects.toThrow("page two unavailable");
  });

  it("partitions 1,001 News entries, including the exact lower boundary and excluding future rows", async () => {
    const candidates = Array.from({ length: 1000 }, (_, i) => candidate(i + 1));
    candidates.push(candidate(1001, { publishedAt: "2026-12-18T00:00:00.000Z" }));
    candidates.push(candidate(1002, { publishedAt: "2026-12-20T00:00:00.001Z" }));
    candidates.push(candidate(1003, { publishedAt: "2026-12-17T23:59:59.999Z" }));
    const repo = repoWith(candidates);
    const index = load(await (await sitemapResponse(repo, true, undefined, NOW)).text(), { xml: true });
    expect(index("sitemapindex sitemap loc").toArray().map((node) => index(node).text())).toEqual([
      absoluteUrl("/news-sitemap-1.xml"), absoluteUrl("/news-sitemap-2.xml"),
    ]);
    const first = load(await (await sitemapResponse(repo, true, "1.xml", NOW)).text(), { xml: true });
    const second = load(await (await sitemapResponse(repo, true, "2.xml", NOW)).text(), { xml: true });
    expect(first("url").length).toBe(1000);
    expect(second("url loc").text()).toBe(absoluteUrl("/news/story-1001"));
    expect((await sitemapResponse(repo, true, "3.xml", NOW)).status).toBe(404);
    expect(partitionSitemap(["🇰🇪", "é", "b"], 100, 2, 11)).toEqual([["🇰🇪"], ["é", "b"]]);
  });
});

describe("editorial configuration", () => {
  it("round-trips an East Africa Time input regardless of the server timezone and rejects adjusted dates", () => {
    expect(parseNairobiWallTime("2026-12-20T07:05")).toBe("2026-12-20T04:05:00.000Z");
    expect(nairobiWallTime("2026-12-20T04:05:00.000Z")).toBe("2026-12-20T07:05");
    expect(parseNairobiWallTime("2026-02-30T07:05")).toBeNull();
    expect(parseNairobiWallTime("2026-12-20T24:05")).toBeNull();
  });

  it("only uses a present and valid owner-configured inbox", () => {
    expect(publicEditorialEmail(undefined)).toBe("");
    expect(publicEditorialEmail("desk+news@example.com")).toBe("desk+news@example.com");
    expect(publicEditorialEmail("desk@example.com?bcc=other@example.com")).toBe("");
  });
});
