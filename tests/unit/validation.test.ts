import { describe, expect, it } from "vitest";

import { articleFormSchema, mediaMetaSchema, settingsFormSchema } from "@/lib/validation/schemas";

const validArticle = {
  id: "",
  slug: "nairobi-bursary-audit",
  headline: "Nairobi bursary audit finds unspent funds",
  standfirst: "",
  editorialDisclosure: "",
  categoryId: "00000000-0000-4000-8000-000000000001",
  authorId: "",
  featuredMediaId: "",
  ogMediaId: "",
  contentJson: JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] }),
  seoTitle: "",
  seoDescription: "",
  canonicalUrl: "",
  noindex: "false",
  correctionNote: "",
  isFeatured: "on",
  isEditorsPick: "false",
  isBreakingCandidate: "false",
  scheduledFor: "",
};

describe("article form validation", () => {
  it("accepts a complete draft and normalises empty optional fields", () => {
    const parsed = articleFormSchema.parse(validArticle);
    expect(parsed.authorId).toBeNull();
    expect(parsed.scheduledFor).toBeNull();
    expect(parsed.isFeatured).toBe(true);
    expect(parsed.noindex).toBe(false);
  });

  it("rejects a missing section and an unsafe canonical URL", () => {
    expect(articleFormSchema.safeParse({ ...validArticle, categoryId: "" }).success).toBe(false);
    expect(articleFormSchema.safeParse({ ...validArticle, canonicalUrl: "javascript:alert(1)" }).success).toBe(
      false,
    );
  });

  it("accepts a form where unchecked checkboxes are absent", () => {
    const rest = { ...validArticle } as Record<string, unknown>;
    for (const key of ["isFeatured", "isEditorsPick", "isBreakingCandidate", "noindex"]) delete rest[key];
    const parsed = articleFormSchema.parse(rest);
    expect(parsed.isFeatured).toBe(false);
    expect(parsed.noindex).toBe(false);
  });

  it("rejects an empty body", () => {
    expect(articleFormSchema.safeParse({ ...validArticle, contentJson: "" }).success).toBe(false);
  });
});

describe("site settings validation", () => {
  it("allows an unset contact email until one is verified", () => {
    const parsed = settingsFormSchema.safeParse({
      siteName: "Sauti Mtaani News",
      tagline: "Governance and development reporting",
      contactEmail: "",
      civicUrl: "https://sautimtaani.site",
      pollUrl: "https://sautimtaani.site/poll",
      pollResultsUrl: "https://sautimtaani.site/results",
      pollMethodologyUrl: "https://sautimtaani.site/method",
      pollContextNote: "",
      pollDataCheckedAt: "",
      newsletterConsentVersion: "2026-12-01",
      newsletterConsentText: "I agree to receive the newsletter and can unsubscribe at any time.",
      defaultSeoDescription: "Reporting and analysis on governance, development and community life in Kenya.",
      footerNote: "",
      maintenanceMessage: "",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("media metadata validation", () => {
  it("requires alternative text and a known rights value", () => {
    const base = {
      id: "",
      altText: "A ward meeting in Kangemi",
      caption: "",
      credit: "",
      creditUrl: "",
      sourceUrl: "",
      rights: "owned",
      rightsNote: "",
      eventDate: "",
      isPublic: "false",
    };
    expect(mediaMetaSchema.safeParse(base).success).toBe(true);
    expect(mediaMetaSchema.safeParse({ ...base, altText: "" }).success).toBe(false);
    expect(mediaMetaSchema.safeParse({ ...base, rights: "borrowed" }).success).toBe(false);
  });
});
