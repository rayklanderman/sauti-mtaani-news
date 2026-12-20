import { expect, test } from "@playwright/test";
import { load } from "cheerio";

import { filesystemRepository as repo } from "../../lib/data/filesystem";
import type { Actor, ArticleInput } from "../../lib/data/types";

const actor: Actor = { id: null, email: "seo-fixture@sauti.local", role: "admin" };

test("serves coherent raw article and archive metadata and valid discovery XML", async ({ request, page, baseURL }) => {
  const sections = (await repo.listCategories()).filter(({ slug }) => slug !== "latest-news");
  const desk = (await repo.listAuthors()).find(({ slug }) => slug === "editorial-desk")!;
  const topic = await repo.createTag("SEO fixture topic", actor);
  const draft: ArticleInput = {
    slug: "seo-fixture", headline: "SEO fixture story", standfirst: "Local newsroom fixture and XML & Unicode 🇰🇪.",
    categoryId: sections[0]!.id, secondaryCategoryIds: [sections[1]!.id], authorId: desk.id, featuredMediaId: null,
    ogMediaId: null, editorialDisclosure: null, correctionNote: null, isFeatured: false, isEditorsPick: false, isBreakingCandidate: false,
    contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Synthetic ]]> </script> fixture." }] }] },
    seo: { title: " ", description: " ", canonicalUrl: null, ogMediaId: null, noindex: false }, tagIds: [topic.id],
  };

  for (let index = 1; index <= 25; index++) {
    await repo.createArticle({ ...draft, slug: "seo-fixture-" + index, headline: "SEO fixture story " + index }, "published", actor);
  }
  const self = "/news/seo-fixture-target";
  await repo.createArticle({ ...draft, slug: "seo-fixture-target" }, "published", actor);
  await repo.createArticle({
    ...draft, slug: "seo-fixture-source",
    seo: { ...draft.seo, canonicalUrl: new URL(self + "/?social=fixture#top", baseURL).href },
  }, "published", actor);
  await repo.createArticle({ ...draft, slug: "seo-fixture-noindex", seo: { ...draft.seo, noindex: true } }, "published", actor);

  for (const agent of ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36", "facebookexternalhit/1.1"]) {
    const get = (url: string) => request.get(url, { headers: { "user-agent": agent }, maxRedirects: 0 });
    const article = await get("/news/seo-fixture-source?utm_source=exercise");
    expect(article.status()).toBe(200);
    const html = load(await article.text());
    expect(html('link[rel="canonical"]').length).toBe(1);
    const canonical = new URL(self, baseURL).href;
    expect(html('link[rel="canonical"]').attr("href")).toBe(canonical);
    expect(html('meta[property="og:url"]').attr("content")).toBe(canonical);
    expect(html('link[type="application/rss+xml"]').length).toBe(1);
    expect(html('meta[name="robots"]').attr("content")).toContain("max-image-preview:large");
    const schema = html('script[type="application/ld+json"]').toArray().map((node) => JSON.parse(html(node).text()));
    const news = schema.find((value) => value["@type"] === "NewsArticle");
    expect(news.mainEntityOfPage["@id"]).toBe(canonical);
    expect(news.author["@type"]).toBe("Organization");
    expect(news.image).toBeUndefined();
    expect(schema.find((value) => value["@type"] === "BreadcrumbList").itemListElement[2].item).toBe(canonical);
    expect(html('a[aria-label="Share on Facebook"]').attr("href")).toContain(encodeURIComponent(canonical));

    for (const route of ["/latest", "/section/" + sections[1]!.slug, "/author/" + desk.slug, "/tag/" + topic.slug]) {
      const second = await get(route + "?page=2");
      expect(second.status(), route).toBe(200);
      const archive = load(await second.text());
      expect(archive('link[rel="canonical"]').attr("href")).toBe(new URL(route + "?page=2", baseURL).href);
      expect(archive('link[type="application/rss+xml"]').length).toBe(1);
      expect(archive('meta[name="robots"]').attr("content") ?? "").not.toContain("noindex");
      const missing = await get(route + "?page=499");
      expect(missing.status(), route).toBe(404);
      const unavailable = load(await missing.text());
      expect(unavailable('link[rel="canonical"]').length).toBe(0);
      expect(unavailable('meta[name="robots"]').attr("content")).toContain("noindex");
    }

    const missing = await get("/news/seo-fixture-does-not-exist");
    expect(missing.status()).toBe(404);
    const missingHtml = load(await missing.text());
    expect(missingHtml('link[rel="canonical"]').length).toBe(0);
    expect(missingHtml('meta[name="robots"]').toArray().map((node) => missingHtml(node).attr("content"))).toEqual(["noindex"]);
  }

  for (const route of ["/rss.xml", "/sitemap.xml", "/news-sitemap.xml"]) {
    const response = await request.get(route);
    expect(response.status()).toBe(200);
    const xml = await response.text();
    expect(await page.evaluate((document) => new DOMParser().parseFromString(document, "application/xml").getElementsByTagName("parsererror").length, xml)).toBe(0);
    expect(xml).toContain("seo-fixture-target");
    expect(xml).not.toContain("seo-fixture-noindex");
    expect(xml).not.toContain("seo-fixture-source");
  }
  const before = await request.get(self);
  const target = (await repo.getPublishedArticleBySlug("seo-fixture-target"))!;
  await repo.recordView(target.id);
  const after = await request.get(self);
  expect(load(await after.text())('meta[property="og:image"]').attr("content")).toBe(load(await before.text())('meta[property="og:image"]').attr("content"));
});
