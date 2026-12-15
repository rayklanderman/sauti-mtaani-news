import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { aiConfigStatus } from "@/lib/ai/config";
import {
  approvalHash,
  classifyCoverage,
  headlineSimilarity,
  isClearedForPublication,
  normalizeUrl,
  seoFor,
  validateArticleSeo,
} from "@/lib/ai/editorial";
import { assertPublicUrl } from "@/lib/ai/providers";
import type { Article, MediaAsset } from "@/lib/types";

function article(overrides: Partial<Article> = {}): Article {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "test-story",
    headline: "Test headline for approval",
    standfirst: "A standfirst.",
    editorialDisclosure: null,
    categoryId: "00000000-0000-4000-8000-000000000002",
    authorId: null,
    status: "draft",
    featuredMediaId: null,
    contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Body." }] }] },
    contentHtml: "<p>Body.</p>",
    plainText: "Body.",
    readingMinutes: 1,
    isFeatured: false,
    isEditorsPick: false,
    isBreakingCandidate: false,
    seo: { title: null, description: null, canonicalUrl: null, noindex: false, ogMediaId: null },
    correctionNote: null,
    correctedAt: null,
    importSourceUrl: null,
    viewCount: 0,
    publishedAt: null,
    scheduledFor: null,
    createdBy: null,
    updatedBy: null,
    createdAt: "2026-12-15T00:00:00.000Z",
    updatedAt: "2026-12-15T00:00:00.000Z",
    ...overrides,
  };
}

describe("publishing studio units", () => {
  it("blocks SSRF targets and allows public https", () => {
    expect(assertPublicUrl("https://www.parliament.go.ke/news").hostname).toBe("www.parliament.go.ke");
    for (const bad of [
      "http://localhost:3000/admin",
      "http://127.0.0.1/secret",
      "http://192.168.1.1/meta",
      "http://10.0.0.5/meta",
      "https://169.254.169.254/latest/meta-data",
      "https://user:pass@example.com/x",
      "file:///etc/passwd",
    ]) {
      expect(() => assertPublicUrl(bad)).toThrow();
    }
  });

  it("normalizes URLs for duplicate detection", () => {
    expect(normalizeUrl("https://WWW.Parliament.go.ke/news/?utm_source=x#top")).toBe(
      "https://parliament.go.ke/news",
    );
  });

  it("classifies coverage from headline similarity", () => {
    const sim = headlineSimilarity("Passaris addresses Pan-African Parliament session", "Passaris addresses Pan-African Parliament");
    expect(sim).toBeGreaterThanOrEqual(0.8);
    expect(classifyCoverage(sim, false)).toBe("already-covered");
    expect(classifyCoverage(sim, true)).toBe("new-developments");
    expect(classifyCoverage(0.6, false)).toBe("potential-duplicate");
    expect(classifyCoverage(0.1, false)).toBe("new");
  });

  it("bounds generated SEO fields to the schema limits", () => {
    const seo = seoFor("A very long headline ".repeat(10), "x".repeat(500), "body");
    expect(seo.title.length).toBeLessThanOrEqual(70);
    expect(seo.description.length).toBeLessThanOrEqual(160);
    expect(seo.slug).toMatch(/^[a-z0-9-]+$/);
  });

  it("binds approval to the exact revision", () => {
    const first = approvalHash(article(), ["tag-1"]);
    expect(approvalHash(article(), ["tag-1"])).toBe(first);
    expect(approvalHash(article({ headline: "Changed headline entirely" }), ["tag-1"])).not.toBe(first);
    expect(approvalHash(article(), ["tag-2"])).not.toBe(first);
  });

  it("requires cleared rights and alt text before publication", () => {
    const media = { rights: "unknown", altText: "x" } as unknown as MediaAsset;
    expect(isClearedForPublication(media)).toBe(false);
    expect(isClearedForPublication({ ...media, rights: "owned" })).toBe(true);
    const findings = validateArticleSeo({
      headline: "H",
      seo: { title: null, description: null, canonicalUrl: null, noindex: false },
      featuredMedia: { ...media, rights: "owned", altText: "" },
      ogMedia: null,
    });
    expect(findings.some((f) => f.level === "blocking")).toBe(true);
  });

  it("keeps AI disabled unless explicitly configured", () => {
    const status = aiConfigStatus();
    expect(["true"]).not.toContain(process.env.NEWS_AI_ENABLED ?? "");
    if (process.env.NEWS_AI_ENABLED !== "true") expect(status.ready).toBe(false);
    expect(status.problems.join(" ")).not.toMatch(/Bearer|sk-/);
  });

  it("schema contract: article mapping uses the real is_breaking column", () => {
    const source = readFileSync(join(process.cwd(), "lib/data/supabase.ts"), "utf8");
    expect(source).toContain("isBreakingCandidate: row.is_breaking");
    expect(source).toContain("is_breaking: input.isBreakingCandidate");
  });
});
