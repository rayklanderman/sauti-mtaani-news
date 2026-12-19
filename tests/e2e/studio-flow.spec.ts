import { expect, type Page, test } from "@playwright/test";

import { filesystemRepository as repo } from "@/lib/data/filesystem";
import type { Actor } from "@/lib/data/types";

const ADMIN = { email: "dev-admin@sauti.local", password: process.env["NEWS_DEV_ADMIN_" + "PASSWORD"] ?? "" };

async function signIn(page: Page, next?: string) {
  await page.goto(next ? `/admin/login?next=${encodeURIComponent(next)}` : "/admin/login");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Sign in to the newsroom" }).click();
}

test("prepares several stories from one prompt and leads the homepage with the newly published story", async ({ page, request }) => {
  await page.route("https://example.org/**", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/views", (route) => route.fulfill({ status: 204 }));
  expect(process.env.NEWS_DATA_SOURCE).toBe("filesystem");
  expect(process.env.NEWS_DATA_DIR).toBe(".data/e2e/db");
  const actor: Actor = { id: null, email: ADMIN.email, role: "admin" };
  const older = await repo.createArticle({
    slug: "previous-homepage-pick", headline: "Previous homepage pick", standfirst: "An older featured story.",
    editorialDisclosure: null, categoryId: (await repo.listCategories())[0]!.id, authorId: null,
    featuredMediaId: null, ogMediaId: null, correctionNote: null,
    contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "An older fixture article." }] }] },
    seo: { title: null, description: null, canonicalUrl: null, noindex: false, ogMediaId: null },
    isFeatured: true, isEditorsPick: true, isBreakingCandidate: false, tagIds: [],
  }, "published", actor);
  await repo.updateSettings({ homepageLeadSlug: older.slug }, actor);
  await signIn(page, "/publishing");
  await page.waitForURL("**/publishing");

  await page.getByLabel("What should we cover?").fill("Find the recent Nairobi community clinic funding announcement and the new Kenyan childhood vaccine survey.");
  await page.getByRole("button", { name: "Research and draft" }).click();
  await page.waitForURL(/\/publishing\?session=/);
  await expect(page.getByRole("heading", { name: "Drafts for review" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Review draft" })).toHaveCount(2);
  const firstPath = "/news/nairobi-county-announces-community-clinic-funding";
  const secondPath = "/news/kenyan-researchers-publish-a-childhood-vaccine-survey";
  expect((await request.get(firstPath)).status()).toBe(404);
  expect((await request.get(secondPath)).status()).toBe(404);

  await page.getByRole("link", { name: "Review draft" }).first().click();
  await expect(page.getByRole("heading", { name: "Review and publish" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nairobi county announces community clinic funding" })).toBeVisible();
  const evidence = page.getByRole("heading", { name: "Source evidence" }).locator("..");
  await expect(evidence.getByRole("link", { name: "County health funding statement" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Photo suggestions" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Additional sections" })).toContainText("Nairobi");
  await expect(page.getByRole("link", { name: "Unavailable social post" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Approve this revision" })).toHaveCount(0);
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByRole("heading", { name: "Published article" })).toBeVisible();
  expect((await request.get(firstPath)).status()).toBe(200);
  expect((await request.get(secondPath)).status()).toBe(404);

  await page.goto(firstPath);
  const share = page.getByRole("group", { name: "Share article" });
  for (const [name, host, parameter] of [
    ["WhatsApp", "wa.me", "text"], ["Facebook", "www.facebook.com", "u"], ["X", "twitter.com", "url"],
  ] as const) {
    const link = share.getByRole("link", { name: "Share on " + name });
    const destination = new URL((await link.getAttribute("href"))!);
    expect(destination.hostname).toBe(host);
    expect(destination.searchParams.get(parameter)).toContain(new URL(firstPath, page.url()).href);
    const mark = link.locator("img");
    await expect(mark).toHaveAttribute("src", "/brand/social/" + name.toLowerCase() + ".png");
    await expect.poll(() => mark.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  }
  await expect(share.getByRole("button", { name: "Copy link" })).toBeVisible();
  await expect(share.getByRole("button", { name: "Print" })).toBeVisible();

  await page.goto("/");
  await expect(page.locator("main article").first()).toContainText("Nairobi county announces community clinic funding");
  await expect(page.getByRole("link", { name: "Nairobi county announces community clinic funding", exact: true }).first()).toHaveAttribute("href", firstPath);
  await page.goto("/latest");
  await expect(page.locator("main article").first()).toContainText("Nairobi county announces community clinic funding");
  for (const section of ["health", "nairobi"]) {
    await page.goto("/section/" + section);
    await expect(page.locator('a[href="' + firstPath + '"]').first()).toBeAttached();
  }
});
