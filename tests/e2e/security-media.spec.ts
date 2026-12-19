import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";
import sharp from "sharp";

import { filesystemRepository as repo } from "@/lib/data/filesystem";
import type { Actor } from "@/lib/data/types";
import { processImage } from "@/lib/media/process";
import { storeProcessedImage } from "@/lib/media/storage";
import { publishMediaAssets } from "@/lib/publishing";

const actor: Actor = { id: null, email: "test-editor@sauti.local", role: "admin" };

test("published photos serve sanitized share images and keep originals private", async ({ page, request }) => {
  expect(process.env.NEWS_DATA_SOURCE).toBe("filesystem");
  expect(process.env.NEWS_DATA_DIR).toBe(".data/e2e/db");
  expect(process.env.NEWS_MEDIA_DIR).toBe(".data/e2e/media");
  await page.route("**/api/views", (route) => route.fulfill({ status: 204 }));

  const source = await sharp({
    create: { width: 800, height: 600, channels: 3, background: "#75608e" },
  })
    .withExif({ IFD0: { Make: "Fixture camera" } })
    .jpeg()
    .toBuffer();
  expect((await sharp(source).metadata()).exif).toBeDefined();
  const processed = await processImage(source);
  const category = (await repo.listCategories())[0];
  expect(category).toBeDefined();

  const stories = [
    { slug: "passaris-nairobi-county-compensation-elias-kibet-rono", name: "Elias Rono" },
    { slug: "esther-passaris-pan-african-parliament-december-2026-session-review", name: "Pan-African Parliament" },
  ];

  const published: Array<{ slug: string; alt: string; original: string; shareUrl: string }> = [];
  for (const story of stories) {
    const id = randomUUID();
    const image = await storeProcessedImage(id, processed);
    const alt = story.name + " local photograph";
    const timestamp = new Date().toISOString();
    await repo.createMedia({
      id,
      ...image,
      width: processed.width,
      height: processed.height,
      bytes: source.byteLength,
      mimeType: processed.original.mimeType,
      altText: alt,
      caption: "Test caption",
      credit: "Test photographer",
      creditUrl: null,
      sourceUrl: null,
      rights: "owned",
      rightsNote: "Generated fixture",
      eventDate: null,
      uploadedBy: null,
      isPublic: false,
      publishedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    }, actor);

    const original = "/media/" + image.storagePath;
    const shareUrl = "/media/" + image.variants.og!.path;
    expect((await request.get(shareUrl)).status()).toBe(404);

    const article = await repo.createArticle({
      slug: story.slug,
      headline: story.name + " media test",
      standfirst: "A local publishing fixture.",
      editorialDisclosure: null,
      categoryId: category.id,
      authorId: null,
      featuredMediaId: id,
      ogMediaId: id,
      contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Test body." }] }] },
      seo: { title: null, description: null, canonicalUrl: null, noindex: false, ogMediaId: id },
      correctionNote: null,
      isFeatured: true,
      isEditorsPick: false,
      isBreakingCandidate: false,
      tagIds: [],
    }, "draft", actor);

    expect(await publishMediaAssets([id])).toBe(1);
    await repo.setArticleStatus(article.id, "published", actor);
    published.push({ slug: story.slug, alt, original, shareUrl });
  }

  for (const { slug, alt, original, shareUrl } of published) {
    const path = "/news/" + slug;
    expect((await page.goto(path))?.status()).toBe(200);
    await expect(page.getByRole("img", { name: alt }).first()).toBeVisible();

    const canonical = new URL(path, page.url()).href;
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonical);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", new URL(shareUrl, canonical).href);
    const og = await request.get(shareUrl);
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toBe("image/jpeg");
    expect(og.headers()["cache-control"]).toContain("public");
    const metadata = await sharp(await og.body()).metadata();
    expect([metadata.width, metadata.height]).toEqual([1200, 630]);
    expect(metadata.exif).toBeUndefined();
    expect((await request.get(original)).status()).toBe(404);
  }

  expect((await page.goto("/"))?.status()).toBe(200);
  for (const story of stories) {
    await expect(page.locator('a[href="/news/' + story.slug + '"]').first()).toBeAttached();
    await expect(page.locator('img[alt="' + story.name + ' local photograph"]').first()).toBeAttached();
  }
});
