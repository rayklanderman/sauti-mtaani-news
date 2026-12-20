import type { Metadata } from "next";

/**
 * Single source of truth for public identity, routes and outbound links.
 * Values are intentionally conservative: nothing here asserts a fact that is
 * not verifiable from the Sauti Mtaani civic platform or the newsroom itself.
 */
export const SITE = {
  name: "Sauti Mtaani News",
  shortName: "Sauti Mtaani",
  masthead: "SAUTI MTAANI NEWS",
  tagline: "Governance · Development · Community",
  description:
    "Reporting and analysis on governance, development and community life in Kenya, published by Sauti Mtaani News.",
  locale: "en_KE",
  language: "en-KE",
  timeZone: "Africa/Nairobi",
  publisher: {
    name: "Sauti Mtaani News",
    legalName: "Sauti Mtaani News",
    city: "Nairobi",
    country: "Kenya",
  },
  contactEmail: "",
  get editorialEmail() {
    return publicEditorialEmail(process.env.NEWS_PUBLIC_EDITORIAL_EMAIL);
  },
  civic: {
    name: "Sauti Mtaani",
    url: "https://www.sautimtaani.site",
    pollUrl:
      "https://www.sautimtaani.site/polls/women-representatives-performance-rankings-2026?scope=national",
    resultsUrl: "https://www.sautimtaani.site/women-representatives/results",
    methodologyUrl: "https://www.sautimtaani.site/women-representatives/about",
    aboutUrl: "https://www.sautimtaani.site/about",
  },
  social: {
    shareViaX: "https://twitter.com/intent/tweet",
    shareViaFacebook: "https://www.facebook.com/sharer/sharer.php",
    shareViaWhatsApp: "https://wa.me/",
  },
} as const;

export type SiteConfig = typeof SITE;

export function publicEditorialEmail(input: string | undefined): string {
  const email = input?.trim() ?? "";
  return /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email) && email.length <= 254
    ? email
    : "";
}

export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  return new URL(configured || (process.env.VERCEL_ENV === "production"
    ? "https://news.sautimtaani.site"
    : "http://localhost:3000")).origin;
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Canonical URL for a public path.
 *
 * Policy:
 * - Built only from the configured public origin (NEXT_PUBLIC_SITE_URL),
 *   never from the request host or untrusted forwarding headers.
 * - Root is "/"; every other path is stripped of trailing slashes so a
 *   resource has one stable canonical form.
 * - Query strings are intentionally not part of the canonical URL; callers
 *   pass the clean path. Paginated archives pass "/latest?page=N" via the
 *   page argument handled by the template.
 */
export function canonicalUrl(path: string): string {
  const normalized = path === "/" ? "/" : path.replace(/\/+$/, "");
  return absoluteUrl(normalized);
}

/** Parses and cleans a stored article URL before resolving it against public articles. */
export function canonicalArticleSlug(input: string | null): string | null {
  if (!input) return null;
  try {
    const parsed = new URL(input);
    if (parsed.origin !== siteUrl() || parsed.username || parsed.password) return null;
    const match = /^\/news\/([a-z0-9]+(?:-[a-z0-9]+)*)\/*$/.exec(parsed.pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

export function safeCanonical(input: string | null, fallbackPath: string): string {
  const slug = canonicalArticleSlug(input);
  return canonicalUrl(slug ? "/news/" + slug : fallbackPath);
}

export const rssAlternate = {
  types: { "application/rss+xml": [{ url: "/rss.xml", title: "Sauti Mtaani News RSS" }] },
};

export function archivePath(path: string, page: number): string {
  return page > 1 ? path + "?page=" + page : path;
}

export function publicPageMetadata(path: string, title: string, description: string, indexable = true): Metadata {
  const canonical = canonicalUrl(path);
  return {
    title,
    description,
    alternates: indexable ? { ...rssAlternate, canonical } : rssAlternate,
    robots: indexable ? undefined : { index: false, follow: true },
    openGraph: {
      type: "website",
      url: canonical,
      title,
      description,
      siteName: SITE.name,
      locale: SITE.locale,
      images: [{ url: "/brand/og-default.jpg", width: 1200, height: 630, alt: SITE.name }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/brand/og-default.jpg"] },
  };
}

export function publisherSchema() {
  return {
    "@type": "NewsMediaOrganization",
    "@id": absoluteUrl("/#publisher"),
    name: SITE.publisher.name,
    url: canonicalUrl("/"),
    logo: { "@type": "ImageObject", url: absoluteUrl("/brand/icon-512.png"), width: 512, height: 512 },
  };
}

export const PUBLIC_NAV = [
  { label: "Latest", href: "/latest" },
  { label: "Nairobi", href: "/section/nairobi" },
  { label: "National", href: "/section/national" },
  { label: "Governance", href: "/section/governance" },
  { label: "Development", href: "/section/development" },
  { label: "Education", href: "/section/education" },
  { label: "Economy", href: "/section/economic-empowerment" },
  { label: "Parliament", href: "/section/parliament" },
  { label: "Women & Youth", href: "/section/women-and-youth" },
  { label: "Fashion", href: "/section/fashion-and-creative-economy" },
  { label: "Health", href: "/section/health" },
  { label: "Environment", href: "/section/environment" },
  { label: "Community", href: "/section/community" },
  { label: "Opinion", href: "/section/opinion-and-analysis" },
  { label: "Multimedia", href: "/section/multimedia" },
] as const;

export const FOOTER_NAV = [
  { label: "About Sauti Mtaani News", href: "/about" },
  { label: "Editorial standards", href: "/about#standards" },
  { label: "Corrections policy", href: "/about#corrections" },
  { label: "Privacy notice", href: "/privacy" },
  { label: "Newsletter", href: "/#newsletter" },
  { label: "Search", href: "/search" },
  { label: "RSS feed", href: "/rss.xml" },
] as const;
