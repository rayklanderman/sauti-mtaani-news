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
    "Independent reporting and analysis on governance, development and community life in Kenya, published by Sauti Mtaani News.",
  locale: "en_KE",
  language: "en-KE",
  timeZone: "Africa/Nairobi",
  publisher: {
    name: "Sauti Mtaani News",
    legalName: "Sauti Mtaani News",
    city: "Nairobi",
    country: "Kenya",
  },
  contactEmail: "[EMAIL]",
  editorialEmail: "[EMAIL]",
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

export function siteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "") ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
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
