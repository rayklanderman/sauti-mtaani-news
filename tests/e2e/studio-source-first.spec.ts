import { expect, test } from "@playwright/test";

const x = "https://x.com/EstherPassaris/status/2134159103110914327?s=19";
const fb = "https://www.facebook.com/share/1CGnt7HLtz/";
const fixturePath = "/news/source-fixture-passaris-seeks-dialogue-for-the-rono-family";

test("mobile source links produce one reusable draft and explicit publication", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("https://example.org/**", (route) => route.fulfill({ status: 204 }));
  await page.goto("/admin/login?next=%2Fpublishing");
  await page.fill("#email", "dev-admin@sauti.local");
  await page.fill("#password", process.env["NEWS_DEV_ADMIN_" + "PASSWORD"] ?? "");
  await page.getByRole("button", { name: "Sign in to the newsroom" }).click();
  await page.waitForURL("**/publishing");
  const input = page.getByLabel("What should we cover?");
  const prompt = "Draft from these two posts " + x + " " + fb;
  await input.fill(prompt);
  await expect(page.getByRole("list", { name: "Submitted source links" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Research and draft" }).click();
  await expect(page.getByRole("heading", { name: "Review and publish" })).toBeVisible({ timeout: 45_000 });
  const sourcePhotos = page.getByRole("heading", { name: "Photographs from the original source" }).locator("..");
  await expect(sourcePhotos.getByRole("img")).toHaveCount(1);
  await expect(sourcePhotos.getByRole("img")).toHaveAttribute("src", "https://pbs.twimg.com/media/ronofixture.jpg");
  await expect(page.getByText("Clinic announcement photography")).toHaveCount(0);
  await page.getByRole("button", { name: "Rewrite from supplied sources" }).click();
  await expect(page.getByRole("heading", { name: "Source fixture: Passaris seeks dialogue for the Rono family" })).toBeVisible();
  const preview = page.url();
  expect((await request.get(fixturePath)).status()).toBe(404);
  const feeds = ["/rss.xml", "/sitemap.xml", "/news-sitemap.xml"];
  for (const feed of feeds) {
    expect(await (await request.get(feed)).text()).not.toContain(fixturePath);
  }

  await page.getByRole("link", { name: "Back to research" }).click();
  await expect(page.getByRole("region", { name: "Original sources" }).getByText("Public page retrieved")).toHaveCount(2);
  const sessionUrl = page.url();
  await page.reload();
  await expect(page.getByRole("link", { name: "Review draft" })).toHaveCount(1);
  await page.getByLabel("What should we cover?").fill(prompt);
  await page.getByRole("button", { name: "Research and draft" }).click();
  await page.waitForURL(preview);
  expect(page.url()).toBe(preview);
  await page.goto(sessionUrl);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByLabel("What should we cover?").fill("Publish this story");
  await page.getByRole("button", { name: "Research and draft" }).click();
  await expect(page.getByRole("link", { name: "Open public article" })).toBeVisible({ timeout: 45_000 });

  await page.goto("/admin/articles?q=Passaris");
  const mobileRow = page.getByRole("row").filter({ hasText: "Passaris seeks dialogue for the Rono family" });
  await expect(mobileRow.getByRole("cell").nth(1)).toHaveText(/Section\s+Nairobi/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

  const publicArticle = await request.get(fixturePath);
  expect(publicArticle.status()).toBe(200);
  const html = await publicArticle.text();
  expect(html).toContain("og:image");
  expect(html).toContain("NewsArticle");
  expect(html).toContain("rel=\"canonical\"");
  const shareImage = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
  expect(shareImage).toBeTruthy();
  expect((await request.get(shareImage!)).headers()["content-type"]).toMatch(/^image\//);
  for (const feed of feeds) {
    await expect.poll(async () => (await request.get(feed)).text(), { message: feed + " lists the published story" }).toContain(fixturePath);
  }
});
