export type ArticleStatus = "draft" | "review" | "scheduled" | "published" | "archived";

export const ARTICLE_STATUSES: ArticleStatus[] = [
  "draft",
  "review",
  "scheduled",
  "published",
  "archived",
];

export const STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: "Draft",
  review: "In review",
  scheduled: "Scheduled",
  published: "Published",
  archived: "Archived",
};

export type EditorRole = "admin" | "editor" | "contributor";

export const EDITOR_ROLES: EditorRole[] = ["admin", "editor", "contributor"];

export const ROLE_LABELS: Record<EditorRole, string> = {
  admin: "Administrator",
  editor: "Editor",
  contributor: "Contributor",
};

export type MediaRights =
  | "owned"
  | "licensed"
  | "cc-by"
  | "public-domain"
  | "fair-dealing"
  | "third-party"
  | "unknown";

export const MEDIA_RIGHTS: { value: MediaRights; label: string }[] = [
  { value: "owned", label: "Owned by Sauti Mtaani News" },
  { value: "licensed", label: "Licensed for editorial use" },
  { value: "cc-by", label: "Creative Commons attribution" },
  { value: "public-domain", label: "Public domain" },
  { value: "fair-dealing", label: "Fair dealing with article-specific approval" },
  { value: "third-party", label: "Third-party — clearance required" },
  { value: "unknown", label: "Unverified" },
];

/* -------------------------------------------------------------------------- */
/* Rich text (Tiptap JSON)                                                     */
/* -------------------------------------------------------------------------- */

export interface RichTextMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichTextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichTextNode[];
  marks?: RichTextMark[];
  text?: string;
}

export interface RichTextDoc {
  type: "doc";
  content: RichTextNode[];
}

export interface StatItem {
  value: string;
  label: string;
  note?: string;
}

export interface EmbedAttrs {
  provider: "youtube" | "vimeo" | "x" | "facebook" | "instagram";
  url: string;
  title?: string;
  caption?: string;
}

/* -------------------------------------------------------------------------- */
/* Entities                                                                    */
/* -------------------------------------------------------------------------- */

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  position: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Author {
  id: string;
  slug: string;
  name: string;
  title: string | null;
  bio: string | null;
  email: string | null;
  avatarUrl: string | null;
  userId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MediaVariant {
  path: string;
  width: number;
  height: number;
  mimeType: string;
  bytes: number;
  /** Absolute public URL once the derivative has been promoted. */
  publicUrl?: string;
}

export interface MediaAsset {
  id: string;
  storagePath: string;
  mimeType: string;
  width: number;
  height: number;
  bytes: number;
  altText: string;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
  sourceUrl: string | null;
  rights: MediaRights;
  rightsNote: string | null;
  eventDate: string | null;
  variants: {
    hero?: MediaVariant;
    medium?: MediaVariant;
    og?: MediaVariant;
    thumb?: MediaVariant;
    avif?: MediaVariant;
    original?: MediaVariant;
  };
  isPublic: boolean;
  servePrivateDerivatives?: boolean;
  publishedAt: string | null;
  uploadedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleSeo {
  title: string | null;
  description: string | null;
  canonicalUrl: string | null;
  noindex: boolean;
  ogMediaId: string | null;
}

export interface Article {
  id: string;
  slug: string;
  headline: string;
  standfirst: string | null;
  editorialDisclosure: string | null;
  categoryId: string;
  secondaryCategoryIds?: string[];
  authorId: string | null;
  status: ArticleStatus;
  featuredMediaId: string | null;
  contentJson: RichTextDoc;
  contentHtml: string;
  plainText: string;
  readingMinutes: number;
  isFeatured: boolean;
  isEditorsPick: boolean;
  isBreakingCandidate: boolean;
  seo: ArticleSeo;
  correctionNote: string | null;
  correctedAt: string | null;
  editorialModifiedAt?: string | null;
  importSourceUrl: string | null;
  viewCount: number;
  publishedAt: string | null;
  scheduledFor: string | null;
  scheduledRevision?: number | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** An article joined with the presentation data the public site needs. */
export interface ArticleView extends Article {
  category: Pick<Category, "id" | "slug" | "name">;
  secondaryCategories?: Pick<Category, "id" | "slug" | "name">[];
  author: Pick<Author, "id" | "slug" | "name" | "title" | "bio"> | null;
  featuredMedia: MediaAsset | null;
  ogMedia: MediaAsset | null;
  tags: Pick<Tag, "id" | "slug" | "name">[];
}

export interface Tag {
  id: string;
  slug: string;
  name: string;
  createdAt: string;
  articleCount?: number;
}

export interface BreakingStory {
  id: string;
  text: string;
  articleId: string | null;
  url: string | null;
  priority: number;
  isActive: boolean;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
  articleSlug?: string | null;
}

export interface Subscriber {
  id: string;
  email: string;
  status: "pending" | "confirmed" | "unsubscribed";
  consentVersion: string;
  consentAt: string;
  confirmedAt: string | null;
  unsubscribedAt: string | null;
  source: string | null;
  createdAt: string;
}

export interface Revision {
  id: string;
  articleId: string;
  revisionNo: number;
  snapshot: {
    headline: string;
    standfirst: string | null;
    slug: string;
    status: ArticleStatus;
    contentJson: RichTextDoc;
    seo: ArticleSeo;
    categoryId: string;
    secondaryCategoryIds?: string[];
    authorId: string | null;
    tagIds?: string[];
  };
  note: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  contactEmail: string;
  civicUrl: string;
  pollUrl: string;
  pollResultsUrl: string;
  pollMethodologyUrl: string;
  pollContextNote: string;
  pollDataCheckedAt: string | null;
  breakingEnabled: boolean;
  newsletterConsentVersion: string;
  newsletterConsentText: string;
  newsletterDoubleOptIn: boolean;
  defaultSeoDescription: string;
  footerNote: string;
  maintenanceMessage: string | null;
  homepageLeadSlug?: string | null;
}

export interface ViewStats {
  totalViews: number;
  viewsLast7Days: number;
  viewsLast30Days: number;
  topArticles: { articleId: string; headline: string; slug: string; views: number }[];
  subscribers: { confirmed: number; pending: number; unsubscribed: number };
  publishedCount: number;
  draftCount: number;
}

export interface SessionUser {
  id: string;
  email: string;
  role: EditorRole;
  displayName: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}
