import { expect, type Page, test } from "@playwright/test";

const ADMIN = { email: "dev-admin@sauti.local", password: process.env["NEWS_DEV_ADMIN_" + "PASSWORD"] ?? "" };

async function signIn(page: Page, next?: string) {
  await page.goto(next ? `/admin/login?next=${encodeURIComponent(next)}` : "/admin/login");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Sign in to the newsroom" }).click();
}

test.describe("publishing studio", () => {
  test("anonymous visitors are sent to sign-in and returned to /publishing", async ({ page }) => {
    await page.goto("/publishing");
    await page.waitForURL(/\/admin\/login\?next=%2Fpublishing/);
    await page.fill("#email", ADMIN.email);
    await page.fill("#password", ADMIN.password);
    await page.getByRole("button", { name: "Sign in to the newsroom" }).click();
    await page.waitForURL("**/publishing");
    await expect(page.getByRole("heading", { name: "AI Publishing Studio" })).toBeVisible();
  });

  test("open-redirect attempts via next are refused", async ({ page }) => {
    await signIn(page, "//evil.example/phish");
    await page.waitForURL("**/admin", { timeout: 15_000 }).catch(() => undefined);
    expect(page.url()).not.toContain("evil.example");
  });

  test("every studio section renders with one prompt input", async ({ page }) => {
    await signIn(page);
    await page.waitForURL(/\/admin/);
    for (const href of [
      "/publishing",
      "/publishing/research",
      "/publishing/articles",
      "/publishing/media",
      "/publishing/seo",
      "/publishing/settings",
    ]) {
      const response = await page.goto(href);
      expect(response?.status(), href).toBe(200);
      await expect(page.locator("body"), href).not.toContainText("Application error");
    }
    await page.goto("/publishing/research");
    await expect(page.getByLabel("What should we cover?")).toBeVisible();
    await page.getByRole("button", { name: /Check today's Pan-African/ }).click();
    await expect(page.getByLabel("What should we cover?")).toHaveValue(/Check today's Pan-African/);
    const settings = await page.goto("/publishing/settings");
    expect(settings?.status()).toBe(200);
    expect(settings?.headers()["content-security-policy"] ?? "").toMatch(/img-src 'self' data: blob: https:;/);
    await expect(page.locator("body")).toContainText("AI research enabled");
  });

  test("news sitemap serves Google News entries for recent articles", async ({ page }) => {
    const response = await page.goto("/news-sitemap.xml");
    expect(response?.status()).toBe(200);
    const body = await page.locator("body").innerText();
    expect(body).toContain("sitemap-news/0.9");
  });

  test("prepares several stories from one prompt and publishes the reviewed story to Latest and its sections", async ({ page, request }) => {
    await page.route("https://example.org/**", (route) => route.fulfill({ status: 204 }));
    await page.route("**/api/views", (route) => route.fulfill({ status: 204 }));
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

    await page.goto("/latest");
    await expect(page.locator("main article").first()).toContainText("Nairobi county announces community clinic funding");
    for (const section of ["health", "nairobi"]) {
      await page.goto("/section/" + section);
      await expect(page.locator('a[href="' + firstPath + '"]').first()).toBeAttached();
    }
  });
});
