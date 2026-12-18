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
});
