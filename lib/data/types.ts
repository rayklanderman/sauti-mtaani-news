import type {
  Article,
  ArticleStatus,
  ArticleView,
  AuditEntry,
  Author,
  BreakingStory,
  Category,
  EditorRole,
  MediaAsset,
  Paginated,
  Revision,
  SiteSettings,
  Subscriber,
  Tag,
  ViewStats,
} from "@/lib/types";

export interface ArticleListQuery {
  categorySlug?: string;
  tagSlug?: string;
  authorSlug?: string;
  q?: string;
  page?: number;
  perPage?: number;
  order?: "newest" | "oldest" | "views";
  featured?: boolean;
  editorsPick?: boolean;
  excludeId?: string;
  since?: string;
  asOf?: string;
}

export interface DiscoveryArticle {
  id: string;
  slug: string;
  headline: string;
  publishedAt: string;
  editorialModifiedAt: string | null;
  seo: Pick<Article["seo"], "canonicalUrl" | "noindex">;
  categoryId: string;
  secondaryCategoryIds: string[];
  authorId: string | null;
  tagIds: string[];
}

export interface DiscoveryQuery {
  asOf: string;
  since?: string;
  after?: Pick<DiscoveryArticle, "id" | "publishedAt">;
  includeTags?: boolean;
}

export interface AdminArticleQuery {
  status?: ArticleStatus | "all";
  q?: string;
  categoryId?: string;
  authorId?: string;
  page?: number;
  perPage?: number;
}

export interface MediaListQuery {
  q?: string;
  rights?: string;
  page?: number;
  perPage?: number;
}

export interface ArticleInput {
  slug: string;
  headline: string;
  standfirst: string | null;
  editorialDisclosure: string | null;
  scheduledFor?: string | null;
  categoryId: string;
  secondaryCategoryIds?: string[];
  authorId: string | null;
  featuredMediaId: string | null;
  ogMediaId: string | null;
  importSourceUrl?: string | null;
  contentJson: Article["contentJson"];
  seo: Article["seo"];
  correctionNote: string | null;
  isFeatured: boolean;
  isEditorsPick: boolean;
  isBreakingCandidate: boolean;
  tagIds: string[];
}

export interface MediaInput {
  caption: string | null;
  altText: string;
  credit: string | null;
  creditUrl: string | null;
  sourceUrl: string | null;
  rights: MediaAsset["rights"];
  rightsNote: string | null;
  eventDate: string | null;
  isPublic: boolean;
}

export interface CategoryInput {
  slug: string;
  name: string;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  position: number;
  isActive: boolean;
}

export interface AuthorInput {
  slug: string;
  name: string;
  title: string | null;
  bio: string | null;
  email: string | null;
  avatarUrl: string | null;
  isActive: boolean;
}

export interface BreakingInput {
  text: string;
  articleId: string | null;
  url: string | null;
  priority: number;
  isActive: boolean;
  startsAt: string;
  endsAt: string | null;
}

export interface Actor {
  id: string | null;
  email: string | null;
  role: EditorRole;
}

export interface ScheduledPublication {
  scheduledFor: string;
  expectedUpdatedAt: string;
  revision: number;
  media: Pick<MediaAsset, "id" | "updatedAt">[];
}

export interface NewsRepository {
  /* public reads ---------------------------------------------------------- */
  getSettings(): Promise<SiteSettings>;
  listPublishedArticles(query: ArticleListQuery): Promise<Paginated<ArticleView>>;
  getPublishedArticleBySlug(slug: string): Promise<ArticleView | null>;
  listCanonicalDependents(slug: string): Promise<string[]>;
  isMediaInPublishedArticle(id: string): Promise<boolean>;
  listRelatedArticles(article: ArticleView, limit?: number): Promise<ArticleView[]>;
  listDiscoveryArticles(query: DiscoveryQuery): Promise<DiscoveryArticle[]>;
  listPublishedSlugs(): Promise<{ slug: string; updatedAt: string; publishedAt: string }[]>;
  listCategories(includeInactive?: boolean): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  listTags(): Promise<Tag[]>;
  getTagBySlug(slug: string): Promise<Tag | null>;
  listAuthors(): Promise<Author[]>;
  getAuthorBySlug(slug: string): Promise<Author | null>;
  listBreakingStories(): Promise<BreakingStory[]>;
  recordView(articleId: string): Promise<void>;

  /* editorial ------------------------------------------------------------- */
  listAdminArticles(query: AdminArticleQuery): Promise<Paginated<Article>>;
  getArticleById(id: string): Promise<Article | null>;
  createArticle(input: ArticleInput, status: ArticleStatus, actor: Actor, id?: string): Promise<Article>;
  updateArticle(id: string, input: ArticleInput, actor: Actor): Promise<Article>;
  setArticleStatus(
    id: string,
    status: ArticleStatus,
    actor: Actor,
    opts?: { publishedAt?: string | null; scheduledFor?: string | null; note?: string | null; expectedUpdatedAt?: string },
  ): Promise<Article>;
  deleteArticle(id: string, actor: Actor): Promise<void>;
  listRevisions(articleId: string): Promise<Revision[]>;
  listArticleTagIds(articleId: string): Promise<string[]>;
  createRevision(articleId: string, actor: Actor, note: string | null): Promise<void>;

  listMedia(query: MediaListQuery): Promise<Paginated<MediaAsset>>;
  getMedia(id: string): Promise<MediaAsset | null>;
  getMediaByPath(path: string): Promise<MediaAsset | null>;
  createMedia(asset: MediaAsset, actor: Actor): Promise<MediaAsset>;
  updateMedia(id: string, input: MediaInput, actor: Actor): Promise<MediaAsset>;
  publishIfScheduled(id: string, expected: ScheduledPublication): Promise<Article | null>;
  publishMedia(ids: string[]): Promise<void>;
  unpublishMedia(ids: string[]): Promise<void>;
  setMediaVariants(id: string, variants: MediaAsset["variants"]): Promise<void>;
  deleteMedia(id: string, actor: Actor): Promise<void>;

  listAllCategories(): Promise<Category[]>;
  upsertCategory(input: CategoryInput, id: string | null, actor: Actor): Promise<Category>;
  deleteCategory(id: string, actor: Actor): Promise<void>;

  listAllAuthors(): Promise<Author[]>;
  upsertAuthor(input: AuthorInput, id: string | null, actor: Actor): Promise<Author>;
  deleteAuthor(id: string, actor: Actor): Promise<void>;

  listAllTags(): Promise<Tag[]>;
  createTag(name: string, actor: Actor): Promise<Tag>;
  deleteTag(id: string, actor: Actor): Promise<void>;

  listAllBreaking(): Promise<BreakingStory[]>;
  upsertBreaking(input: BreakingInput, id: string | null, actor: Actor): Promise<BreakingStory>;
  deleteBreaking(id: string, actor: Actor): Promise<void>;

  listSubscribers(query?: { page?: number; perPage?: number; status?: Subscriber["status"] }): Promise<Paginated<Subscriber>>;
  updateSubscriberStatus(id: string, status: Subscriber["status"], actor: Actor): Promise<void>;
  createSubscriber(input: {
    email: string;
    consentVersion: string;
    source: string | null;
    ipHash: string | null;
    userAgent: string | null;
  }): Promise<{ confirmToken: string; unsubscribeToken: string }>;
  confirmSubscriber(token: string): Promise<"confirmed" | "already" | "invalid">;
  unsubscribeSubscriber(token: string): Promise<boolean>;

  logAudit(entry: Omit<AuditEntry, "id" | "createdAt">): Promise<void>;

  updateSettings(patch: Partial<SiteSettings>, actor: Actor): Promise<SiteSettings>;
  getAnalytics(): Promise<ViewStats>;
  listAudit(limit?: number, photoDecision?: { articleId: string; mediaId: string }): Promise<AuditEntry[]>;
  listEditorRoles(): Promise<(Actor & { displayName: string; isActive: boolean })[]>;
  upsertEditorRole(userId: string, role: EditorRole, displayName: string, actor: Actor): Promise<void>;
  removeEditorRole(userId: string, actor: Actor): Promise<void>;
}
