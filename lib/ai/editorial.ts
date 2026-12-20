import { createHash } from "node:crypto";

import { normaliseSlug } from "@/lib/articles/derive";
import type { Article, MediaAsset } from "@/lib/types";

export const VERIFICATION_STATES = [
  "corroborated",
  "primary-source-confirmed",
  "attributed-statement",
  "conflicting-evidence",
  "insufficient-evidence",
  "unverified",
] as const;
export type VerificationState = (typeof VERIFICATION_STATES)[number];

export const BLOCKING_CLAIM_STATES: VerificationState[] = [
  "conflicting-evidence",
  "insufficient-evidence",
  "unverified",
];

export function isVerificationState(value: unknown): value is VerificationState {
  return typeof value === "string" && (VERIFICATION_STATES as readonly string[]).includes(value);
}

export function normalizeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_|^fbclid$|^gclid$|^mc_/i.test(key)) url.searchParams.delete(key);
    }
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.toString();
  } catch {
    return raw.trim().toLowerCase();
  }
}

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 2),
  );
}

export function headlineSimilarity(a: string, b: string): number {
  const left = tokens(a);
  const right = tokens(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

export type CoverageStatus = "new" | "already-covered" | "new-developments" | "potential-duplicate";

export function classifyCoverage(similarity: number, hasNewDevelopment: boolean): CoverageStatus {
  if (similarity >= 0.8) return hasNewDevelopment ? "new-developments" : "already-covered";
  if (similarity >= 0.5) return "potential-duplicate";
  return "new";
}

export function truncate(text: string, max: number): string {
  const value = text.replace(/\s+/g, " ").trim();
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export function seoFor(headline: string, standfirst: string | null, plainText: string) {
  return {
    title: truncate(headline, 70),
    description: truncate(standfirst?.trim() || plainText, 160),
    slug: normaliseSlug(headline),
  };
}

export interface SeoFinding {
  level: "blocking" | "warning";
  message: string;
}

export function validateArticleSeo(article: {
  headline: string;
  seo: { title: string | null; description: string | null; canonicalUrl: string | null; noindex: boolean };
  featuredMedia: MediaAsset | null;
  ogMedia: MediaAsset | null;
}): SeoFinding[] {
  const findings: SeoFinding[] = [];
  if (!article.seo.title?.trim()) findings.push({ level: "warning", message: "No SEO title; the headline will be used." });
  if (!article.seo.description?.trim()) findings.push({ level: "warning", message: "No meta description; the standfirst will be used." });
  if (article.seo.title && article.seo.title.length > 70) findings.push({ level: "warning", message: "SEO title is longer than 70 characters." });
  if (article.seo.description && article.seo.description.length > 200) findings.push({ level: "warning", message: "Meta description is longer than 200 characters." });
  if (article.seo.noindex) findings.push({ level: "warning", message: "Article is marked noindex." });
  if (!article.featuredMedia) findings.push({ level: "warning", message: "Select a representative editorial photograph when one is available." });
  if (!article.ogMedia?.variants?.og && !article.featuredMedia?.variants?.og) findings.push({ level: "warning", message: "The article uses the branded social card." });
  const image = article.ogMedia ?? article.featuredMedia;
  if (image && image.altText.trim().length < 2) findings.push({ level: "blocking", message: "Social/featured image has no alternative text." });
  return findings;
}

/** Mirrors lib/media/promotion-policy.ts, the storage trust boundary. */
export function isClearedForPublication(media: MediaAsset): boolean {
  return ["owned", "licensed", "cc-by", "public-domain"].includes(media.rights);
}

export function approvalHash(article: Article, tagIds: string[]): string {
  const payload = JSON.stringify({
    headline: article.headline,
    slug: article.slug,
    standfirst: article.standfirst,
    contentJson: article.contentJson,
    featuredMediaId: article.featuredMediaId,
    ogMediaId: article.seo.ogMediaId,
    seo: article.seo,
    categoryId: article.categoryId,
    ...(article.secondaryCategoryIds?.length ? { secondaryCategoryIds: [...article.secondaryCategoryIds].sort() } : {}),
    authorId: article.authorId,
    tagIds: [...tagIds].sort(),
  });
  return createHash("sha256").update(payload).digest("hex");
}
