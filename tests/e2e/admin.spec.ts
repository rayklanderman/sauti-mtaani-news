import { expect, type Page, test } from "@playwright/test";

const ADMIN = { email: "dev-admin@sauti.local", password: "sauti-news-e2e-admin" };

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.getByRole("button", { name: "Sign in to the newsroom" }).click();
  await page.waitForURL("**/admin");
}

test.describe("newsroom", () => {
  test("anonymous visitors are redirected to sign-in", async ({ page }) => {
    await page.goto("/admin");
    await page.waitForURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("wrong credentials are rejected", async ({ page }) => {
    await page.goto("/admin/login");
    await page.fill("#email", ADMIN.email);
    await page.fill("#password", "definitely-not-the-password");
    await page.getByRole("button", { name: "Sign in to the newsroom" }).click();
    await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  });

  test("every admin navigation destination renders for an admin", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("link", { name: "Sauti Mtaani News" }).first()).toBeVisible();

    const nav = page.getByRole("navigation", { name: "Newsroom" }).getByRole("link");
    const hrefs = await nav.evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    expect(hrefs.length).toBeGreaterThanOrEqual(10);

    for (const href of hrefs) {
      const response = await page.goto(href);
      expect(response?.status(), href).toBe(200);
      await expect(page.locator("body"), href).not.toContainText("Application error");
      await expect(page.locator("main"), href).toBeVisible();
    }
  });

  test("a draft can be created from the editor and appears in the list", async ({ page }) => {
    await signIn(page);
    const headline = `E2E draft ${Date.now()}`;

    await page.goto("/admin/articles/new");
    await page.getByRole("textbox", { name: "Headline", exact: true }).fill(headline);
    await page.locator('select[name="categoryId"]').selectOption({ index: 1 });
    await page.getByRole("button", { name: "Save draft" }).click();

    await page.waitForURL(/\/admin\/articles\/[0-9a-f-]+\/edit\?saved=save/);
    await expect(page.getByText("Draft saved.")).toBeVisible();
    await expect(page.getByRole("heading", { name: headline })).toBeVisible();

    await page.goto("/admin/articles");
    await expect(page.getByRole("link", { name: headline })).toBeVisible();
  });

  test("the media library rejects a non-image upload", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/media");
    await page.getByText("Upload a photograph").click();
    await page.locator('input[name="file"]').setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("not an image"),
    });
    await page.locator('input[name="altText"]').fill("A test file");
    await page.getByRole("button", { name: "Upload", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/media\?error=/);
    await expect(page.getByText("Only JPEG, PNG, WebP and AVIF photographs are accepted.", { exact: true })).toBeVisible();
  });
});

