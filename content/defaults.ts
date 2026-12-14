import type { Author, Category, SiteSettings, Tag } from "@/lib/types";

const SEED_DATE = "2026-12-09T06:00:00.000Z";

function category(
  id: number,
  slug: string,
  name: string,
  description: string,
  position: number,
): Category {
  return {
    id: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
    slug,
    name,
    description,
    seoTitle: null,
    seoDescription: null,
    position,
    isActive: true,
    createdAt: SEED_DATE,
    updatedAt: SEED_DATE,
  };
}

export const DEFAULT_CATEGORIES: Category[] = [
  category(1, "latest-news", "Latest News", "The most recent reporting from across [PERSON_NAME].", 10),
  category(2, "nairobi", "Nairobi", "County government, wards, services and civic life in the capital.", 20),
  category(3, "national", "National", "Kenyan public affairs beyond the capital.", 30),
  category(4, "governance", "Governance", "Accountability, public leadership, devolution and civic participation.", 40),
  category(5, "development", "Development", "Infrastructure, projects and public investment.", 50),
  category(6, "education", "Education", "Schools, bursaries, scholarships and learning outcomes.", 60),
  category(7, "economic-empowerment", "Economic Empowerment", "Livelihoods, enterprise, grants and the informal economy.", 70),
  category(8, "parliament", "Parliament", "Legislation, oversight and representation.", 80),
  category(9, "women-and-youth", "Women and Youth", "Affirmative action, participation and opportunity.", 90),
  category(10, "fashion-and-creative-economy", "Fashion and Creative Economy", "Design, textiles, culture and creative enterprise.", 100),
  category(11, "health", "Health", "Community health, facilities and public health policy.", 110),
  category(12, "environment", "Environment", "Conservation, climate, water and urban ecology.", 120),
  category(13, "community", "Community", "Neighbourhood reporting and local initiatives.", 130),
  category(14, "opinion-and-analysis", "Opinion and Analysis", "Arguments, explainers and editorial analysis.", 140),
  category(15, "multimedia", "Multimedia", "Video, audio, photo essays and interviews.", 150),
];

export const DEFAULT_AUTHORS: Author[] = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    slug: "editorial-desk",
    name: "Editorial Desk",
    title: "Sauti Mtaani News",
    bio: "Reporting, verification and analysis produced by the Sauti Mtaani News editorial desk.",
    email: null,
    avatarUrl: null,
    userId: null,
    isActive: true,
    createdAt: SEED_DATE,
    updatedAt: SEED_DATE,
  },
];

function tag(id: number, slug: string, name: string): Tag {
  return {
    id: `40000000-0000-4000-8000-${String(id).padStart(12, "0")}`,
    slug,
    name,
    createdAt: SEED_DATE,
  };
}

export const DEFAULT_TAGS: Tag[] = [
  tag(1, "women-representatives", "Women Representatives"),
  tag(2, "ngaaf", "NGAAF"),
  tag(3, "bursaries", "Bursaries"),
  tag(4, "nairobi-county", "Nairobi County"),
  tag(5, "economic-empowerment", "Economic Empowerment"),
  tag(6, "vocational-training", "Vocational Training"),
  tag(7, "creative-economy", "Creative Economy"),
  tag(8, "community-health", "Community Health"),
  tag(9, "environment", "Environment"),
  tag(10, "public-participation", "Public Participation"),
];

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "Sauti Mtaani News",
  tagline: "Governance · Development · Community",
  contactEmail: "[EMAIL]",
  civicUrl: "https://www.sautimtaani.site",
  pollUrl:
    "https://www.sautimtaani.site/polls/women-representatives-performance-rankings-2026?scope=national",
  pollResultsUrl: "https://www.sautimtaani.site/women-representatives/results",
  pollMethodologyUrl: "https://www.sautimtaani.site/women-representatives/about",
  pollContextNote:
    "Participation in the civic platform's polls is voluntary and self-selected. Results are not a scientific or representative survey of any county. Figures must always be shown with the date they were retrieved and a link to the live methodology.",
  pollDataCheckedAt: null,
  breakingEnabled: true,
  newsletterConsentVersion: "2026-12-01",
  newsletterConsentText:
    "I agree to receive occasional email updates from Sauti Mtaani News about published reporting, investigations and public-interest coverage. I understand that I can unsubscribe at any time, and that my address will not be sold or shared with third parties for marketing.",
  newsletterDoubleOptIn: true,
  defaultSeoDescription:
    "Independent reporting and analysis on governance, development and community life in Nairobi, Kenya. Published by Sauti Mtaani News.",
  footerNote:
    "Sauti Mtaani News is an editorial publication. Polling data referenced in our reporting is operated by the Sauti Mtaani civic platform and is clearly attributed.",
  maintenanceMessage: null,
};
