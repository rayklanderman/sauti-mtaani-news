import { describe, expect, it } from "vitest";

import { canonicalUrl, safeCanonical, siteUrl } from "@/lib/site";

describe("canonicalUrl", () => {
  it("builds absolute canonicals from the configured origin", () => {
    expect(canonicalUrl("/")).toBe(siteUrl() + "/");
    expect(canonicalUrl("/latest")).toBe(siteUrl() + "/latest");
    expect(canonicalUrl("/news/a-slug")).toBe(siteUrl() + "/news/a-slug");
  });

  it("strips trailing slashes so a resource has one stable form", () => {
    expect(canonicalUrl("/latest/")).toBe(siteUrl() + "/latest");
    expect(canonicalUrl("/section/nairobi//")).toBe(siteUrl() + "/section/nairobi");
  });

  it("keeps the root as a single slash", () => {
    expect(canonicalUrl("/")).toBe(siteUrl() + "/");
  });
});

describe("safeCanonical", () => {
  it("uses the self-canonical fallback when input is absent", () => {
    expect(safeCanonical(null, "/news/a-slug")).toBe(siteUrl() + "/news/a-slug");
    expect(safeCanonical("", "/news/a-slug")).toBe(siteUrl() + "/news/a-slug");
  });

  it("returns same-origin editor overrides as canonicals", () => {
    expect(safeCanonical(siteUrl() + "/news/a-slug", "/news/fallback")).toBe(siteUrl() + "/news/a-slug");
  });

  it("falls back to self-canonical for cross-domain overrides", () => {
    expect(safeCanonical("https://evil.example.com/news/x", "/news/a-slug")).toBe(siteUrl() + "/news/a-slug");
  });

  it("falls back to self-canonical for unsafe schemes and userinfo", () => {
    expect(safeCanonical("javascript:alert(1)", "/news/a-slug")).toBe(siteUrl() + "/news/a-slug");
    expect(safeCanonical("ftp://files.example.com/x", "/news/a-slug")).toBe(siteUrl() + "/news/a-slug");
    expect(safeCanonical("https://user:pass@" + new URL(siteUrl()).host + "/news/a", "/news/a-slug")).toBe(
      siteUrl() + "/news/a-slug",
    );
  });

  it("falls back to self-canonical for malformed input", () => {
    expect(safeCanonical("not a url", "/news/a-slug")).toBe(siteUrl() + "/news/a-slug");
  });
});
