import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, it, vi } from "vitest";

import { DEFAULT_CATEGORIES } from "@/content/defaults";
import { filesystemRepository as repo } from "@/lib/data/filesystem";
import type { Actor, ArticleInput } from "@/lib/data/types";

it("lists an article in all its sections and only once in Latest", async () => {
  const directory = await mkdtemp(join(tmpdir(), "news-sections-"));
  const originalCwd = vi.spyOn(process, "cwd").mockReturnValue(directory);
  vi.stubEnv("NEWS_DATA_DIR", "db");
  try {
    const sectionId = (slug: string) => DEFAULT_CATEGORIES.find((category) => category.slug === slug)!.id;
    const parliament = sectionId("parliament");
    const health = sectionId("health");
    const actor: Actor = { id: null, email: null, role: "editor" };
    const copy: ArticleInput = {
      slug: "affordable-cancer-care", headline: "Affordable cancer care considered in Parliament",
      standfirst: null, editorialDisclosure: null, authorId: null, featuredMediaId: null, ogMediaId: null,
      categoryId: parliament, secondaryCategoryIds: [parliament, health, health],
      contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Report." }] }] },
      seo: { title: null, description: null, canonicalUrl: null, noindex: false, ogMediaId: null },
      correctionNote: null, isFeatured: false, isEditorsPick: false, isBreakingCandidate: false, tagIds: [],
    };

    const story = await repo.createArticle(copy, "published", actor);
    expect(story.secondaryCategoryIds).toEqual([health]);
    for (const categorySlug of ["parliament", "health"]) {
      const section = await repo.listPublishedArticles({ categorySlug });
      expect(section.items.map(({ id }) => id)).toEqual([story.id]);
    }
    const latest = await repo.listPublishedArticles({});
    expect(latest.items.map(({ id }) => id)).toEqual([story.id]);
    expect(latest.items[0]?.category.slug).toBe("parliament");
    expect(latest.items[0]?.secondaryCategories?.map(({ slug }) => slug)).toEqual(["health"]);

    const edited = await repo.updateArticle(story.id, { ...copy, secondaryCategoryIds: [] }, actor);
    expect(edited.publishedAt).toBe(story.publishedAt);
    expect((await repo.listPublishedArticles({ categorySlug: "health" })).total).toBe(0);
    expect((await repo.listPublishedArticles({ categorySlug: "parliament" })).total).toBe(1);
  } finally {
    originalCwd.mockRestore();
    vi.unstubAllEnvs();
    await rm(directory, { recursive: true, force: true });
  }
});
