import { expect, test } from "@playwright/test";

const PLACEHOLDER = /\[(PERSON_NAME|ADDRESS|EMAIL)\]/;

test.describe("public site", () => {
  test("homepage renders the launch edition without placeholders", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Sauti Mtaani News/);
    await expect(page.getByText("Launch edition")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Governance, development and community reporting/ }),
    ).toBeVisible();

    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(PLACEHOLDER);
    expect(body).not.toMatch(/lorem ipsum/i);
  });

  test("every public route loads and carries the masthead", async ({ page }) => {
    for (const path of ["/latest", "/about", "/privacy", "/search?q=news"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.getByRole("banner"), path).toBeVisible();
      await expect(page.locator("body"), path).not.toContainText("[PERSON_NAME]");
    }
  });

  test("brand assets and the manifest are served", async ({ request }) => {
    for (const path of [
      "/brand/logo-mark.svg",
      "/brand/favicon.svg",
      "/brand/apple-touch-icon.png",
      "/brand/og-default.jpg",
      "/manifest.webmanifest",
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
    }
  });

  test("homepage does not overflow a phone viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(page.getByRole("banner")).toBeVisible();
  });
});
