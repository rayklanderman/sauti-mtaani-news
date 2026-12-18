import { BLOCKING_CLAIM_STATES, isVerificationState, normalizeUrl } from "./editorial";
import type { Claim, ProposedStory } from "./store";

export function researchWindow(prompt: string): number {
  const range = prompt.match(/\b(?:past|last|previous)\s+(\d+)\s+(day|week|month)s?\b/i);
  if (range) {
    const days = Number(range[1]) * ({ day: 1, week: 7, month: 30 }[range[2]!.toLowerCase()] ?? 1);
    return Math.min(90, Math.max(1, days));
  }
  if (/\byesterday\b/i.test(prompt)) return 2;
  if (/\btoday\b|\bpast 24 hours\b/i.test(prompt)) return 1;
  if (/\bthis month\b/i.test(prompt)) return 30;
  return 7;
}

export function topicSearches(prompt: string, topics: string[], max: number): string[] {
  const terms = [...new Set(topics.map((topic) => topic.trim().slice(0, 140)).filter(Boolean))];
  if (!terms.length) terms.push(prompt.slice(0, 300));
  const combined = terms.length === 1 ? terms[0]! : "(" + terms.join(" OR ") + ")";
  const queries = [
    combined,
    combined + " official statement government announcement",
    combined + " (site:facebook.com OR site:x.com OR site:youtube.com)",
    ...terms,
    ...terms.map((topic) => topic + " latest news independent reporting"),
  ];
  return [...new Set(queries)].slice(0, max);
}

export function hasArticleEvidence(markdown: string | null): boolean {
  const body = markdown?.trim() ?? "";
  return body.length >= 50 && !/^(?:log in|sign in|access denied|please enable javascript|just a moment|you’re temporarily blocked)\b/i.test(body);
}

export function isSocialSource(url: string): boolean {
  const host = new URL(url).hostname;
  return /(?:^|\.)(?:facebook\.com|x\.com|twitter\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|linkedin\.com)$/.test(host);
}

export function verifyClaim(
  text: string,
  rawStatus: unknown,
  proposedUrls: string[],
  retrieved: ReadonlyMap<string, string>,
): Claim {
  const sourceUrls = [...new Set(proposedUrls.flatMap((url) => retrieved.get(normalizeUrl(url)) ?? []))];
  let status = isVerificationState(rawStatus) ? rawStatus : "unverified";
  if (!sourceUrls.length) status = "insufficient-evidence";
  if (status === "corroborated") {
    const independentHosts = new Set(sourceUrls
      .filter((url) => !isSocialSource(url))
      .map((url) => new URL(url).hostname.replace(/^(?:www|m)\./, "")));
    if (independentHosts.size < 2) status = "attributed-statement";
  }
  if (status === "primary-source-confirmed" && sourceUrls.every(isSocialSource)) status = "attributed-statement";
  return { text, status, sourceUrls };
}

export function supportedClaims(story: ProposedStory): Claim[] {
  return story.claims.filter((claim) => claim.sourceUrls.length > 0
    && isVerificationState(claim.status)
    && !BLOCKING_CLAIM_STATES.includes(claim.status));
}

export function storySections(
  available: { id: string; slug: string }[],
  primary: string | null,
  secondary: string[] = [],
) {
  const sections = available.filter(({ slug }) => slug !== "latest-news");
  const category = sections.find(({ slug }) => slug === primary)
    ?? sections.find(({ slug }) => slug === "national") ?? sections[0];
  if (!category) throw new Error("No active editorial sections are available.");
  const secondaryCategoryIds = [...new Set(secondary)].flatMap((candidate) => {
    const match = sections.find(({ slug }) => slug === candidate);
    return match && match.id !== category.id ? [match.id] : [];
  }).slice(0, 3);
  return { category, secondaryCategoryIds };
}
