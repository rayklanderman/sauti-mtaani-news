import { createHash, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";

import { canonicalArticleSlug } from "@/lib/site";
import path from "node:path";

import { DEFAULT_AUTHORS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS, DEFAULT_TAGS } from "@/content/defaults";
import { deriveContent } from "@/lib/articles/derive";
import { serverEnv } from "@/lib/env.server";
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
import { paginate } from "@/lib/utils";

import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "./errors";
import type {
  Actor,
  AdminArticleQuery,
  ArticleInput,
  ArticleListQuery,
  DiscoveryArticle,
  DiscoveryQuery,
  ScheduledPublication,
  AuthorInput,
  BreakingInput,
  CategoryInput,
  MediaInput,
  MediaListQuery,
  NewsRepository,
} from "./types";

/* -------------------------------------------------------------------------- */
/* Store                                                                      */
/* -------------------------------------------------------------------------- */

interface StoredSubscriber extends Subscriber {
  confirmationTokenHash: string | null;
  unsubscribeTokenHash: string | null;
}

interface StoredRole {
  userId: string;
  email: string;
  role: EditorRole;
  displayName: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoredView {
  articleId: string;
  day: string;
  views: number;
}

interface FsStore {
  version: 1;
  categories: Category[];
  authors: Author[];
  media: MediaAsset[];
  articles: Article[];
  articleTags: { articleId: string; tagId: string }[];
  tags: Tag[];
  revisions: Revision[];
  breaking: BreakingStory[];
  subscribers: StoredSubscriber[];
  settings: SiteSettings;
  audit: AuditEntry[];
  views: StoredView[];
  roles: StoredRole[];
}

function storeFile(): string {
  return path.join(process.cwd(), serverEnv.dataDir, "news.json");
}

function emptyStore(): FsStore {
  return {
    version: 1,
    categories: DEFAULT_CATEGORIES,
    authors: DEFAULT_AUTHORS,
    media: [],
    articles: [],
    articleTags: [],
    tags: DEFAULT_TAGS,
    revisions: [],
    breaking: [],
    subscribers: [],
    settings: DEFAULT_SETTINGS,
    audit: [],
    views: [],
    roles: [],
  };
}

function readStore(): FsStore {
  const file = storeFile();
  if (!fs.existsSync(file)) return emptyStore();
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<FsStore>;
  return { ...emptyStore(), ...parsed, version: 1 };
}

function writeStore(store: FsStore) {
  const file = storeFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

let writeChain: Promise<unknown> = Promise.resolve();

function mutate<T>(fn: (store: FsStore) => T): Promise<T> {
  const next = writeChain.then(() => {
    const store = readStore();
    const result = fn(store);
    writeStore(store);
    return result;
  });
  writeChain = next.catch(() => undefined);
  return next;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const now = () => new Date().toISOString();

function canEditAll(actor: Actor): boolean {
  return actor.role === "admin" || actor.role === "editor";
}

function isPublished(article: Article, at = Date.now()): boolean {
  return (
    article.status === "published" &&
    Boolean(article.publishedAt) &&
    new Date(article.publishedAt as string).getTime() <= at
  );
}

function assertCanEdit(article: Article, actor: Actor) {
  if (canEditAll(actor)) return;
  if (
    actor.role === "contributor" &&
    actor.id &&
    article.createdBy === actor.id &&
    (article.status === "draft" || article.status === "review")
  ) {
    return;
  }
  throw new ForbiddenError("Contributors may only edit their own drafts and submissions.");
}

function assertStatusChange(article: Article, status: ArticleStatus, actor: Actor) {
  if (canEditAll(actor)) return;
  const ownArticle = actor.id && article.createdBy === actor.id;
  const submit = article.status === "draft" && status === "review";
  const recall = article.status === "review" && status === "draft";
  if (ownArticle && (submit || recall)) return;
  throw new ForbiddenError("Contributors can submit drafts for review but cannot publish or archive them.");
}

function findCategory(store: FsStore, id: string): Category {
  const found = store.categories.find((item) => item.id === id);
  if (!found) throw new ValidationError("The selected category no longer exists.");
  return found;
}

function findAuthor(store: FsStore, id: string | null): Author | null {
  if (!id) return null;
  return store.authors.find((item) => item.id === id) ?? null;
}

function mediaFor(store: FsStore, id: string | null): MediaAsset | null {
  if (!id) return null;
  return store.media.find((item) => item.id === id) ?? null;
}

function tagsFor(store: FsStore, articleId: string): Tag[] {
  const ids = store.articleTags.filter((link) => link.articleId === articleId).map((link) => link.tagId);
  return store.tags.filter((tag) => ids.includes(tag.id));
}

function decorate(store: FsStore, article: Article): ArticleView {
  const category = store.categories.find((item) => item.id === article.categoryId);
  return {
    ...article,
    category: category ?? {
      id: article.categoryId,
      slug: "uncategorised",
      name: "Uncategorised",
      description: null,
      seoTitle: null,
      seoDescription: null,
      position: 999,
      isActive: false,
      createdAt: article.createdAt,
      updatedAt: article.updatedAt,
    },
    secondaryCategories: store.categories.filter((item) =>
      item.isActive && article.secondaryCategoryIds?.includes(item.id)),
    author: findAuthor(store, article.authorId),
    featuredMedia: mediaFor(store, article.featuredMediaId),
    ogMedia: mediaFor(store, article.seo.ogMediaId),
    tags: tagsFor(store, article.id),
  };
}

function matchesQuery(article: Article, store: FsStore, query: ArticleListQuery): boolean {
  if (query.categorySlug) {
    const category = store.categories.find((item) => item.slug === query.categorySlug && item.isActive);
    if (!category || (article.categoryId !== category.id && !article.secondaryCategoryIds?.includes(category.id))) return false;
  }
  if (query.authorSlug) {
    const author = store.authors.find((item) => item.slug === query.authorSlug);
    if (!author || article.authorId !== author.id) return false;
  }
  if (query.tagSlug) {
    const tag = store.tags.find((item) => item.slug === query.tagSlug);
    if (!tag) return false;
    const linked = store.articleTags.some((link) => link.articleId === article.id && link.tagId === tag.id);
    if (!linked) return false;
  }
  if (query.featured && !article.isFeatured) return false;
  if (query.editorsPick && !article.isEditorsPick) return false;
  if (query.excludeId && article.id === query.excludeId) return false;
  if (query.since) {
    const since = new Date(query.since).getTime();
    if (!article.publishedAt || new Date(article.publishedAt).getTime() < since) return false;
  }
  if (query.q) {
    const needle = query.q.toLowerCase();
    const haystack = `${article.headline} ${article.standfirst ?? ""} ${article.plainText}`.toLowerCase();
    if (!haystack.includes(needle)) return false;
  }
  return true;
}

function sortArticles(items: Article[], order: ArticleListQuery["order"] = "newest"): Article[] {
  return [...items].sort((a, b) => {
    if (order === "views") return b.viewCount - a.viewCount;
    const at = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
    const bt = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
    const chronologicalOrder = at - bt || Date.parse(a.createdAt) - Date.parse(b.createdAt);
    return (order === "oldest" ? chronologicalOrder : -chronologicalOrder) || a.id.localeCompare(b.id);
  });
}

function snapshotOf(article: Article): Revision["snapshot"] {
  return {
    headline: article.headline,
    standfirst: article.standfirst,
    slug: article.slug,
    status: article.status,
    contentJson: article.contentJson,
    seo: article.seo,
    categoryId: article.categoryId,
    secondaryCategoryIds: article.secondaryCategoryIds,
    authorId: article.authorId,
  };
}

function nextRevisionNo(store: FsStore, articleId: string): number {
  return store.revisions.filter((revision) => revision.articleId === articleId).length + 1;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function nextAuditId(store: FsStore): number {
  return store.audit.reduce((max, entry) => Math.max(max, entry.id), 0) + 1;
}

function paginated<T>(items: T[], page = 1, perPage = 12): Paginated<T> {
  return paginate(items, page, perPage);
}

/* -------------------------------------------------------------------------- */
/* Public reads                                                               */
/* -------------------------------------------------------------------------- */

async function listPublishedArticles(query: ArticleListQuery = {}): Promise<Paginated<ArticleView>> {
  const store = readStore();
  const filtered = sortArticles(
    store.articles.filter((article) => isPublished(article, query.asOf ? Date.parse(query.asOf) : undefined) && matchesQuery(article, store, query)),
    query.order,
  );
  const result = paginated(filtered, query.page ?? 1, query.perPage ?? 12);
  return { ...result, items: result.items.map((article) => decorate(store, article)) };
}

async function getPublishedArticleBySlug(slug: string): Promise<ArticleView | null> {
  const store = readStore();
  const article = store.articles.find((item) => item.slug === slug);
  if (!article || !isPublished(article)) return null;
  return decorate(store, article);
}

async function listCanonicalDependents(slug: string): Promise<string[]> {
  return readStore().articles
    .filter((article) => article.slug !== slug && isPublished(article) && canonicalArticleSlug(article.seo.canonicalUrl) === slug)
    .map((article) => article.slug);
}

async function isMediaInPublishedArticle(id: string): Promise<boolean> {
  return readStore().articles.some((article) => isPublished(article) && (
    article.featuredMediaId === id || article.seo.ogMediaId === id
    || (article.contentJson.content ?? []).some((node) => node.type === "figure" && node.attrs?.mediaId === id)
  ));
}

async function listRelatedArticles(article: ArticleView, limit = 3): Promise<ArticleView[]> {
  const store = readStore();
  const tagIds = article.tags.map((tag) => tag.id);
  const scored = store.articles
    .filter((candidate) => candidate.id !== article.id && isPublished(candidate))
    .map((candidate) => {
      const shared = store.articleTags.filter(
        (link) => link.articleId === candidate.id && tagIds.includes(link.tagId),
      ).length;
      const sameCategory = candidate.categoryId === article.categoryId ? 1 : 0;
      return { candidate, score: shared * 2 + sameCategory };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || (b.candidate.publishedAt ?? "").localeCompare(a.candidate.publishedAt ?? ""));

  return scored.slice(0, limit).map((entry) => decorate(store, entry.candidate));
}

async function listDiscoveryArticles({ asOf, since, after, includeTags }: DiscoveryQuery): Promise<DiscoveryArticle[]> {
  const store = readStore();
  const at = Date.parse(asOf);
  const oldest = since ? Date.parse(since) : -Infinity;
  const cursor = after ? Date.parse(after.publishedAt) : Infinity;
  const articles = store.articles.filter((article) => {
    if (!isPublished(article, at) || !article.publishedAt) return false;
    const timestamp = Date.parse(article.publishedAt);
    return timestamp >= oldest && (timestamp < cursor || (timestamp === cursor && Boolean(after && article.id < after.id)));
  });
  articles.sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!) || b.id.localeCompare(a.id));
  return articles.slice(0, 100).map((article) => ({
    id: article.id,
    slug: article.slug,
    headline: article.headline,
    publishedAt: article.publishedAt!,
    editorialModifiedAt: article.editorialModifiedAt ?? null,
    seo: { canonicalUrl: article.seo.canonicalUrl, noindex: article.seo.noindex },
    categoryId: article.categoryId,
    secondaryCategoryIds: article.secondaryCategoryIds ?? [],
    authorId: article.authorId,
    tagIds: includeTags ? store.articleTags.filter((link) => link.articleId === article.id).map((link) => link.tagId) : [],
  }));
}

async function listPublishedSlugs() {
  const store = readStore();
  return store.articles
    .filter((article) => isPublished(article))
    .map((article) => ({
      slug: article.slug,
      updatedAt: article.updatedAt,
      publishedAt: article.publishedAt as string,
    }));
}

async function listCategories(includeInactive = false): Promise<Category[]> {
  const store = readStore();
  return store.categories
    .filter((category) => includeInactive || category.isActive)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
}

async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const store = readStore();
  return store.categories.find((category) => category.slug === slug && category.isActive) ?? null;
}

async function listTags(): Promise<Tag[]> {
  const store = readStore();
  return store.tags
    .map((tag) => ({
      ...tag,
      articleCount: store.articleTags.filter(
        (link) =>
          link.tagId === tag.id && store.articles.some((a) => a.id === link.articleId && isPublished(a)),
      ).length,
    }))
    .sort((a, b) => (b.articleCount ?? 0) - (a.articleCount ?? 0) || a.name.localeCompare(b.name));
}

async function getTagBySlug(slug: string): Promise<Tag | null> {
  const store = readStore();
  return store.tags.find((tag) => tag.slug === slug) ?? null;
}

async function listAuthors(): Promise<Author[]> {
  const store = readStore();
  return store.authors.filter((author) => author.isActive);
}

async function getAuthorBySlug(slug: string): Promise<Author | null> {
  const store = readStore();
  return store.authors.find((author) => author.slug === slug && author.isActive) ?? null;
}

async function listBreakingStories(): Promise<BreakingStory[]> {
  const store = readStore();
  if (!store.settings.breakingEnabled) return [];
  const at = Date.now();
  return store.breaking
    .filter(
      (story) =>
        story.isActive &&
        new Date(story.startsAt).getTime() <= at &&
        (!story.endsAt || new Date(story.endsAt).getTime() > at),
    )
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 8)
    .map((story) => {
      const article = story.articleId ? store.articles.find((item) => item.id === story.articleId) : null;
      return { ...story, articleSlug: article?.slug ?? null };
    });
}

async function recordView(articleId: string): Promise<void> {
  await mutate((store) => {
    const article = store.articles.find((item) => item.id === articleId);
    if (!article || !isPublished(article)) return;
    const day = new Date().toISOString().slice(0, 10);
    const existing = store.views.find((view) => view.articleId === articleId && view.day === day);
    if (existing) existing.views += 1;
    else store.views.push({ articleId, day, views: 1 });
    article.viewCount += 1;
  });
}

async function getSettings(): Promise<SiteSettings> {
  return readStore().settings;
}

/* -------------------------------------------------------------------------- */
/* Editorial: articles                                                        */
/* -------------------------------------------------------------------------- */

async function listAdminArticles(query: AdminArticleQuery = {}): Promise<Paginated<Article>> {
  const store = readStore();
  const status = query.status ?? "all";
  const needle = query.q?.toLowerCase();
  const items = store.articles
    .filter((article) => status === "all" || article.status === status)
    .filter((article) => (!query.categoryId || article.categoryId === query.categoryId || article.secondaryCategoryIds?.includes(query.categoryId)))
    .filter((article) => (query.authorId ? article.authorId === query.authorId : true))
    .filter((article) =>
      needle
        ? `${article.headline} ${article.standfirst ?? ""} ${article.slug}`.toLowerCase().includes(needle)
        : true,
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return paginate(items, query.page ?? 1, query.perPage ?? 20);
}

async function getArticleById(id: string): Promise<Article | null> {
  return readStore().articles.find((article) => article.id === id) ?? null;
}

function buildArticle(
  store: FsStore,
  input: ArticleInput,
  status: ArticleStatus,
  actor: Actor,
  existing?: Article,
): Article {
  findCategory(store, input.categoryId);
  const secondaryCategoryIds = [...new Set(input.secondaryCategoryIds ?? existing?.secondaryCategoryIds ?? [])]
    .filter((id) => id !== input.categoryId);
  for (const id of secondaryCategoryIds) {
    if (findCategory(store, id).slug === "latest-news") throw new ValidationError("Choose an editorial section.");
  }

  const clash = store.articles.find((article) => article.slug === input.slug && article.id !== existing?.id);
  if (clash) throw new ConflictError("Another article already uses that URL slug.");

  if (input.featuredMediaId && !mediaFor(store, input.featuredMediaId)) {
    throw new ValidationError("The selected featured image no longer exists.");
  }

  const derived = deriveContent(input.contentJson);
  const timestamp = now();
  const scheduledFor = status === "scheduled" ? (existing?.scheduledFor ?? input.scheduledFor ?? null) : null;
  if (status === "scheduled" && !scheduledFor) {
    throw new ValidationError("Choose a publication time before scheduling an article.");
  }

  const changed = existing?.status === "published" && (
    existing.headline !== input.headline || existing.standfirst !== input.standfirst
    || existing.editorialDisclosure !== input.editorialDisclosure || existing.featuredMediaId !== input.featuredMediaId
    || existing.correctionNote !== input.correctionNote || existing.categoryId !== input.categoryId
    || existing.authorId !== input.authorId || JSON.stringify(existing.secondaryCategoryIds ?? []) !== JSON.stringify(secondaryCategoryIds)
    || JSON.stringify(existing.contentJson) !== JSON.stringify(input.contentJson)
  );

  return {
    id: existing?.id ?? randomUUID(),
    slug: input.slug,
    headline: input.headline,
    standfirst: input.standfirst,
    editorialDisclosure: input.editorialDisclosure,
    categoryId: input.categoryId,
    secondaryCategoryIds,
    authorId: input.authorId,
    status,
    featuredMediaId: input.featuredMediaId,
    contentJson: input.contentJson,
    contentHtml: derived.contentHtml,
    plainText: derived.plainText,
    readingMinutes: derived.readingMinutes,
    isFeatured: input.isFeatured,
    isEditorsPick: input.isEditorsPick,
    isBreakingCandidate: input.isBreakingCandidate,
    seo: input.seo,
    correctionNote: input.correctionNote,
    correctedAt: input.correctionNote
      ? (existing?.correctionNote === input.correctionNote ? existing.correctedAt : timestamp)
      : null,
    editorialModifiedAt: changed ? timestamp : existing?.editorialModifiedAt ?? null,
    importSourceUrl: input.importSourceUrl ?? existing?.importSourceUrl ?? null,
    viewCount: existing?.viewCount ?? 0,
    publishedAt:
      status === "published" ? (existing?.publishedAt ?? timestamp) : (existing?.publishedAt ?? null),
    scheduledFor,
    scheduledRevision: existing?.scheduledRevision ?? null,
    createdBy: existing?.createdBy ?? actor.id,
    updatedBy: actor.id,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}

function replaceTags(store: FsStore, articleId: string, tagIds: string[]) {
  store.articleTags = store.articleTags.filter((link) => link.articleId !== articleId);
  for (const tagId of Array.from(new Set(tagIds))) {
    if (store.tags.some((tag) => tag.id === tagId)) {
      store.articleTags.push({ articleId, tagId });
    }
  }
}

async function createArticle(input: ArticleInput, status: ArticleStatus, actor: Actor, id?: string): Promise<Article> {
  if (!canEditAll(actor) && status !== "draft" && status !== "review") {
    throw new ForbiddenError("Contributors can only create drafts or submit them for review.");
  }
  return mutate((store) => {
    const existing = id ? store.articles.find((entry) => entry.id === id) : undefined;
    if (existing) throw new ConflictError("This Studio draft already exists.");
    const article = buildArticle(store, input, status, actor);
    if (id) article.id = id;
    store.articles.push(article);
    replaceTags(store, article.id, input.tagIds);
    store.revisions.push({
      id: randomUUID(),
      articleId: article.id,
      revisionNo: 1,
      snapshot: snapshotOf(article),
      note: "Created",
      createdBy: actor.id,
      createdAt: now(),
    });
    return article;
  });
}

async function updateArticle(id: string, input: ArticleInput, actor: Actor): Promise<Article> {
  return mutate((store) => {
    const existing = store.articles.find((article) => article.id === id);
    if (!existing) throw new NotFoundError("That article no longer exists.");
    assertCanEdit(existing, actor);

    const updated = buildArticle(store, input, existing.status, actor, existing);
    store.articles = store.articles.map((article) => (article.id === id ? updated : article));
    replaceTags(store, id, input.tagIds);
    store.revisions.push({
      id: randomUUID(),
      articleId: id,
      revisionNo: nextRevisionNo(store, id),
      snapshot: snapshotOf(updated),
      note: actor.role === "contributor" ? "Draft updated by contributor" : "Article updated",
      createdBy: actor.id,
      createdAt: now(),
    });
    return updated;
  });
}

async function setArticleStatus(
  id: string,
  status: ArticleStatus,
  actor: Actor,
  opts: { publishedAt?: string | null; scheduledFor?: string | null; note?: string | null; expectedUpdatedAt?: string } = {},
): Promise<Article> {
  return mutate((store) => {
    const existing = store.articles.find((article) => article.id === id);
    if (!existing) throw new NotFoundError("That article no longer exists.");
    assertStatusChange(existing, status, actor);
    if (opts.expectedUpdatedAt && opts.expectedUpdatedAt !== existing.updatedAt) {
      throw new ValidationError("The article changed. Review the latest draft before approving it.");
    }
    const schedule = opts.scheduledFor ?? existing.scheduledFor;
    if (status === "scheduled" && (!schedule || !(Date.parse(schedule) > Date.now()) || !["draft", "review", "scheduled"].includes(existing.status))) {
      throw new ValidationError("Choose a future publication time in East Africa Time for an unpublished article.");
    }

    const revision = nextRevisionNo(store, id);
    const timestamp = now();
    const updated: Article = {
      ...existing,
      status,
      publishedAt:
        status === "published" ? (opts.publishedAt ?? existing.publishedAt ?? timestamp) : existing.publishedAt,
      scheduledFor: status === "scheduled" ? schedule : status === "published" ? null : existing.scheduledFor,
      scheduledRevision: status === "scheduled" ? revision : null,
      updatedAt: timestamp,
      updatedBy: actor.id,
    };

    store.articles = store.articles.map((article) => (article.id === id ? updated : article));
    store.revisions.push({
      id: randomUUID(),
      articleId: id,
      revisionNo: revision,
      snapshot: snapshotOf(updated),
      note: opts.note ?? `Status changed to ${status}`,
      createdBy: actor.id,
      createdAt: timestamp,
    });
    return updated;
  });
}

async function deleteArticle(id: string, actor: Actor): Promise<void> {
  if (actor.role !== "admin") throw new ForbiddenError("Only administrators can delete articles.");
  await mutate((store) => {
    if (!store.articles.some((article) => article.id === id)) {
      throw new NotFoundError("That article no longer exists.");
    }
    store.articles = store.articles.filter((article) => article.id !== id);
    store.articleTags = store.articleTags.filter((link) => link.articleId !== id);
    store.revisions = store.revisions.filter((revision) => revision.articleId !== id);
    store.views = store.views.filter((view) => view.articleId !== id);
  });
}

async function listRevisions(articleId: string): Promise<Revision[]> {
  return readStore()
    .revisions.filter((revision) => revision.articleId === articleId)
    .sort((a, b) => b.revisionNo - a.revisionNo);
}

async function listArticleTagIds(articleId: string): Promise<string[]> {
  return readStore()
    .articleTags.filter((link) => link.articleId === articleId)
    .map((link) => link.tagId);
}

async function createRevision(articleId: string, actor: Actor, note: string | null): Promise<void> {
  await mutate((store) => {
    const article = store.articles.find((item) => item.id === articleId);
    if (!article) throw new NotFoundError("That article no longer exists.");
    store.revisions.push({
      id: randomUUID(),
      articleId,
      revisionNo: nextRevisionNo(store, articleId),
      snapshot: snapshotOf(article),
      note,
      createdBy: actor.id,
      createdAt: now(),
    });
  });
}

/* -------------------------------------------------------------------------- */
/* Media                                                                      */
/* -------------------------------------------------------------------------- */

async function listMedia(query: MediaListQuery = {}): Promise<Paginated<MediaAsset>> {
  const store = readStore();
  const needle = query.q?.toLowerCase();
  const items = store.media
    .filter((asset) => (query.rights ? asset.rights === query.rights : true))
    .filter((asset) =>
      needle
        ? `${asset.altText} ${asset.caption ?? ""} ${asset.credit ?? ""}`.toLowerCase().includes(needle)
        : true,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return paginate(items, query.page ?? 1, query.perPage ?? 24);
}

async function getMedia(id: string): Promise<MediaAsset | null> {
  return readStore().media.find((asset) => asset.id === id) ?? null;
}

async function getMediaByPath(storagePath: string): Promise<MediaAsset | null> {
  const store = readStore();
  return (
    store.media.find(
      (asset) =>
        asset.storagePath === storagePath ||
        Object.values(asset.variants).some((variant) => variant?.path === storagePath),
    ) ?? null
  );
}

async function createMedia(asset: MediaAsset, actor: Actor): Promise<MediaAsset> {
  return mutate((store) => {
    if (store.media.some((existing) => existing.storagePath === asset.storagePath)) {
      throw new ConflictError("That media record already exists.");
    }
    const record = { ...asset, uploadedBy: asset.uploadedBy ?? actor.id };
    store.media.push(record);
    return record;
  });
}

async function updateMedia(id: string, input: MediaInput, actor: Actor): Promise<MediaAsset> {
  return mutate((store) => {
    const existing = store.media.find((asset) => asset.id === id);
    if (!existing) throw new NotFoundError("That media item no longer exists.");
    if (!canEditAll(actor) && existing.uploadedBy !== actor.id) {
      throw new ForbiddenError("You can only edit media you uploaded.");
    }
    const updated = { ...existing, ...input, updatedAt: now() };
    store.media = store.media.map((asset) => (asset.id === id ? updated : asset));
    return updated;
  });
}

async function publishMedia(ids: string[]): Promise<void> {
  await mutate((store) => {
    const timestamp = now();
    store.media = store.media.map((asset) =>
      ids.includes(asset.id) ? { ...asset, isPublic: true, publishedAt: asset.publishedAt ?? timestamp } : asset,
    );
  });
}

async function setMediaVariants(id: string, variants: MediaAsset["variants"]): Promise<void> {
  await mutate((store) => {
    const asset = store.media.find((item) => item.id === id);
    if (!asset) throw new NotFoundError("That media item no longer exists.");
    asset.variants = variants;
    asset.updatedAt = now();
  });
}

async function unpublishMedia(ids: string[]): Promise<void> {
  await mutate((store) => {
    store.media = store.media.map((asset) =>
      ids.includes(asset.id) ? { ...asset, isPublic: false, publishedAt: null } : asset,
    );
  });
}

async function publishIfScheduled(id: string, expected: ScheduledPublication): Promise<Article | null> {
  return mutate((store) => {
    const existing = store.articles.find((article) => article.id === id);
    const revision = nextRevisionNo(store, id);
    if (!existing || existing.status !== "scheduled" || existing.scheduledFor !== expected.scheduledFor
      || !(Date.parse(expected.scheduledFor) <= Date.now()) || existing.updatedAt !== expected.expectedUpdatedAt
      || existing.scheduledRevision !== expected.revision || revision !== expected.revision + 1) return null;

    const assets = expected.media.map(({ id, updatedAt }) => store.media.find((asset) => asset.id === id && asset.updatedAt === updatedAt));
    if (assets.some((asset) => !asset)) return null;

    const timestamp = now();
    for (const asset of assets) {
      if (asset && !asset.isPublic) Object.assign(asset, { isPublic: true, publishedAt: timestamp, updatedAt: timestamp });
    }
    const updated: Article = {
      ...existing,
      status: "published",
      publishedAt: existing.publishedAt ?? timestamp,
      scheduledFor: null,
      scheduledRevision: null,
      updatedAt: timestamp,
      updatedBy: null,
    };

    store.articles = store.articles.map((article) => (article.id === id ? updated : article));
    store.revisions.push({
      id: randomUUID(), articleId: id, revisionNo: revision, snapshot: snapshotOf(updated),
      note: "Published by the server scheduler", createdBy: null, createdAt: timestamp,
    });
    store.audit.push({
      id: nextAuditId(store), actorId: null, actorEmail: "scheduler", action: "article.publish_scheduled",
      entityType: "article", entityId: id, summary: "Scheduled article published", metadata: {}, createdAt: timestamp,
    });
    return updated;
  });
}

async function deleteMedia(id: string, actor: Actor): Promise<void> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can delete media.");
  await mutate((store) => {
    const inUse = store.articles.some(
      (article) =>
        article.featuredMediaId === id ||
        article.seo.ogMediaId === id ||
        article.contentJson.content.some((node) => JSON.stringify(node).includes(`/media/${id}/`)),
    );
    if (inUse) throw new ConflictError("This image is used by an article. Remove it there first.");
    store.media = store.media.filter((asset) => asset.id !== id);
  });
}

/* -------------------------------------------------------------------------- */
/* Taxonomy and desks                                                         */
/* -------------------------------------------------------------------------- */

async function listAllCategories(): Promise<Category[]> {
  return listCategories(true);
}

async function upsertCategory(input: CategoryInput, id: string | null, actor: Actor): Promise<Category> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage categories.");
  return mutate((store) => {
    const clash = store.categories.find((category) => category.slug === input.slug && category.id !== id);
    if (clash) throw new ConflictError("Another category already uses that slug.");
    const timestamp = now();
    const record: Category = {
      id: id ?? randomUUID(),
      ...input,
      createdAt: id ? (store.categories.find((category) => category.id === id)?.createdAt ?? timestamp) : timestamp,
      updatedAt: timestamp,
    };
    if (id && !store.categories.some((category) => category.id === id)) {
      throw new NotFoundError("That category no longer exists.");
    }
    store.categories = id
      ? store.categories.map((category) => (category.id === id ? record : category))
      : [...store.categories, record];
    return record;
  });
}

async function deleteCategory(id: string, actor: Actor): Promise<void> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage categories.");
  await mutate((store) => {
    if (store.articles.some((article) => article.categoryId === id || article.secondaryCategoryIds?.includes(id))) {
      throw new ConflictError("Move or archive the articles in this category first.");
    }
    store.categories = store.categories.filter((category) => category.id !== id);
  });
}

async function listAllAuthors(): Promise<Author[]> {
  return readStore().authors;
}

async function upsertAuthor(input: AuthorInput, id: string | null, actor: Actor): Promise<Author> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage authors.");
  return mutate((store) => {
    const clash = store.authors.find((author) => author.slug === input.slug && author.id !== id);
    if (clash) throw new ConflictError("Another author already uses that slug.");
    const timestamp = now();
    const record: Author = {
      id: id ?? randomUUID(),
      ...input,
      userId: id ? (store.authors.find((author) => author.id === id)?.userId ?? null) : null,
      createdAt: id ? (store.authors.find((author) => author.id === id)?.createdAt ?? timestamp) : timestamp,
      updatedAt: timestamp,
    };
    if (id && !store.authors.some((author) => author.id === id)) {
      throw new NotFoundError("That author no longer exists.");
    }
    store.authors = id ? store.authors.map((author) => (author.id === id ? record : author)) : [...store.authors, record];
    return record;
  });
}

async function deleteAuthor(id: string, actor: Actor): Promise<void> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage authors.");
  await mutate((store) => {
    if (store.articles.some((article) => article.authorId === id)) {
      throw new ConflictError("Reassign this author's articles before deleting the profile.");
    }
    store.authors = store.authors.filter((author) => author.id !== id);
  });
}

async function listAllTags(): Promise<Tag[]> {
  return readStore().tags;
}

async function createTag(name: string, actor: Actor): Promise<Tag> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage tags.");
  return mutate((store) => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const clash = store.tags.find((tag) => tag.slug === slug || tag.name.toLowerCase() === name.toLowerCase());
    if (clash) return clash;
    const record: Tag = { id: randomUUID(), slug, name, createdAt: now() };
    store.tags.push(record);
    return record;
  });
}

async function deleteTag(id: string, actor: Actor): Promise<void> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage tags.");
  await mutate((store) => {
    store.tags = store.tags.filter((tag) => tag.id !== id);
    store.articleTags = store.articleTags.filter((link) => link.tagId !== id);
  });
}

/* -------------------------------------------------------------------------- */
/* Breaking news                                                              */
/* -------------------------------------------------------------------------- */

async function listAllBreaking(): Promise<BreakingStory[]> {
  return readStore().breaking.sort((a, b) => b.priority - a.priority);
}

async function upsertBreaking(input: BreakingInput, id: string | null, actor: Actor): Promise<BreakingStory> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage the breaking-news ticker.");
  return mutate((store) => {
    const timestamp = now();
    const existing = id ? store.breaking.find((story) => story.id === id) : undefined;
    if (id && !existing) throw new NotFoundError("That ticker item no longer exists.");
    const record: BreakingStory = {
      id: id ?? randomUUID(),
      ...input,
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };
    store.breaking = id
      ? store.breaking.map((story) => (story.id === id ? record : story))
      : [...store.breaking, record];
    return record;
  });
}

async function deleteBreaking(id: string, actor: Actor): Promise<void> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage the breaking-news ticker.");
  await mutate((store) => {
    store.breaking = store.breaking.filter((story) => story.id !== id);
  });
}

/* -------------------------------------------------------------------------- */
/* Newsletter                                                                 */
/* -------------------------------------------------------------------------- */

async function listSubscribers(
  query: { page?: number; perPage?: number; status?: Subscriber["status"] } = {},
): Promise<Paginated<Subscriber>> {
  const store = readStore();
  const items = store.subscribers
    .filter((subscriber) => (query.status ? subscriber.status === query.status : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ confirmationTokenHash: _c, unsubscribeTokenHash: _u, ...subscriber }) => subscriber);
  return paginate(items, query.page ?? 1, query.perPage ?? 50);
}

async function updateSubscriberStatus(
  id: string,
  status: Subscriber["status"],
  actor: Actor,
): Promise<void> {
  if (!canEditAll(actor)) throw new ForbiddenError("Only editors can manage subscribers.");
  await mutate((store) => {
    const subscriber = store.subscribers.find((item) => item.id === id);
    if (!subscriber) throw new NotFoundError("That subscriber no longer exists.");
    subscriber.status = status;
    subscriber.unsubscribedAt = status === "unsubscribed" ? now() : null;
  });
}

async function createSubscriber(input: {
  email: string;
  consentVersion: string;
  source: string | null;
  ipHash: string | null;
  userAgent: string | null;
}): Promise<{ confirmToken: string; unsubscribeToken: string }> {
  const confirmToken = randomBytes(32).toString("base64url");
  const unsubscribeToken = randomBytes(32).toString("base64url");
  const email = input.email.trim().toLowerCase();

  await mutate((store) => {
    const existing = store.subscribers.find((subscriber) => subscriber.email.toLowerCase() === email);
    const timestamp = now();
    const base: StoredSubscriber = existing ?? {
      id: randomUUID(),
      email,
      status: "pending",
      consentVersion: input.consentVersion,
      consentAt: timestamp,
      confirmedAt: null,
      unsubscribedAt: null,
      source: input.source,
      createdAt: timestamp,
      confirmationTokenHash: null,
      unsubscribeTokenHash: null,
    };
    const record: StoredSubscriber = {
      ...base,
      status: existing?.status === "confirmed" ? "confirmed" : "pending",
      consentVersion: input.consentVersion,
      consentAt: timestamp,
      unsubscribedAt: null,
      source: input.source ?? base.source,
      confirmationTokenHash: hashToken(confirmToken),
      unsubscribeTokenHash: hashToken(unsubscribeToken),
    };
    store.subscribers = existing
      ? store.subscribers.map((subscriber) => (subscriber.id === existing.id ? record : subscriber))
      : [...store.subscribers, record];
  });

  return { confirmToken, unsubscribeToken };
}

async function confirmSubscriber(token: string): Promise<"confirmed" | "already" | "invalid"> {
  const hash = hashToken(token);
  return mutate((store) => {
    const subscriber = store.subscribers.find((item) => item.confirmationTokenHash === hash);
    if (!subscriber) return "invalid" as const;
    if (subscriber.status === "confirmed") return "already" as const;
    subscriber.status = "confirmed";
    subscriber.confirmedAt = now();
    subscriber.confirmationTokenHash = null;
    return "confirmed" as const;
  });
}

async function unsubscribeSubscriber(token: string): Promise<boolean> {
  const hash = hashToken(token);
  return mutate((store) => {
    const subscriber = store.subscribers.find((item) => item.unsubscribeTokenHash === hash);
    if (!subscriber) return false;
    subscriber.status = "unsubscribed";
    subscriber.unsubscribedAt = now();
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/* Settings, analytics, audit, roles                                          */
/* -------------------------------------------------------------------------- */

async function updateSettings(patch: Partial<SiteSettings>, actor: Actor): Promise<SiteSettings> {
  if (actor.role !== "admin") throw new ForbiddenError("Only administrators can change site settings.");
  return mutate((store) => {
    store.settings = { ...store.settings, ...patch };
    return store.settings;
  });
}

async function getAnalytics(): Promise<ViewStats> {
  const store = readStore();
  const today = new Date();
  const iso = (daysAgo: number) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - daysAgo);
    return date.toISOString().slice(0, 10);
  };
  const from7 = iso(6);
  const from30 = iso(29);

  const totalViews = store.views.reduce((sum, view) => sum + view.views, 0);
  const viewsLast7Days = store.views.filter((view) => view.day >= from7).reduce((sum, view) => sum + view.views, 0);
  const viewsLast30Days = store.views.filter((view) => view.day >= from30).reduce((sum, view) => sum + view.views, 0);

  const byArticle = new Map<string, number>();
  for (const view of store.views.filter((entry) => entry.day >= from30)) {
    byArticle.set(view.articleId, (byArticle.get(view.articleId) ?? 0) + view.views);
  }
  const topArticles = Array.from(byArticle.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([articleId, views]) => {
      const article = store.articles.find((item) => item.id === articleId);
      return { articleId, headline: article?.headline ?? "Deleted article", slug: article?.slug ?? "", views };
    });

  return {
    totalViews,
    viewsLast7Days,
    viewsLast30Days,
    topArticles,
    subscribers: {
      confirmed: store.subscribers.filter((subscriber) => subscriber.status === "confirmed").length,
      pending: store.subscribers.filter((subscriber) => subscriber.status === "pending").length,
      unsubscribed: store.subscribers.filter((subscriber) => subscriber.status === "unsubscribed").length,
    },
    publishedCount: store.articles.filter((article) => article.status === "published").length,
    draftCount: store.articles.filter((article) => article.status === "draft" || article.status === "review").length,
  };
}

async function listAudit(limit = 100, photoDecision?: { articleId: string; mediaId: string }): Promise<AuditEntry[]> {
  return readStore().audit.filter((entry) => !photoDecision || (
    entry.entityType === "article" && entry.entityId === photoDecision.articleId && entry.action === "publishing.source_photo_approved"
    && entry.metadata.mediaId === photoDecision.mediaId && entry.metadata.rights === "fair-dealing"
  )).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

async function listEditorRoles(): Promise<(Actor & { displayName: string; isActive: boolean })[]> {
  return readStore().roles.map((role) => ({
    id: role.userId,
    email: role.email,
    role: role.role,
    displayName: role.displayName,
    isActive: role.isActive,
  }));
}

async function upsertEditorRole(
  userId: string,
  role: EditorRole,
  displayName: string,
  actor: Actor,
): Promise<void> {
  if (actor.role !== "admin") throw new ForbiddenError("Only administrators can manage newsroom roles.");
  await mutate((store) => {
    const existing = store.roles.find((entry) => entry.userId === userId);
    const timestamp = now();
    const record: StoredRole = {
      userId,
      email: existing?.email ?? "",
      role,
      displayName,
      isActive: true,
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };
    store.roles = existing
      ? store.roles.map((entry) => (entry.userId === userId ? record : entry))
      : [...store.roles, record];
  });
}

async function removeEditorRole(userId: string, actor: Actor): Promise<void> {
  if (actor.role !== "admin") throw new ForbiddenError("Only administrators can manage newsroom roles.");
  await mutate((store) => {
    store.roles = store.roles.filter((entry) => entry.userId !== userId);
  });
}

async function logAudit(entry: Omit<AuditEntry, "id" | "createdAt">): Promise<void> {
  await mutate((store) => {
    store.audit.push({ ...entry, id: nextAuditId(store), createdAt: now() });
    if (store.audit.length > 5000) store.audit = store.audit.slice(-5000);
  });
}

/* -------------------------------------------------------------------------- */
/* Export                                                                     */
/* -------------------------------------------------------------------------- */

export const filesystemRepository: NewsRepository = {
  getSettings,
  listPublishedArticles,
  getPublishedArticleBySlug,
  listCanonicalDependents,
  isMediaInPublishedArticle,
  listRelatedArticles,
  listDiscoveryArticles,
  listPublishedSlugs,
  listCategories,
  getCategoryBySlug,
  listTags,
  getTagBySlug,
  listAuthors,
  getAuthorBySlug,
  listBreakingStories,
  recordView,
  listAdminArticles,
  getArticleById,
  createArticle,
  updateArticle,
  setArticleStatus,
  deleteArticle,
  listRevisions,
  listArticleTagIds,
  createRevision,
  listMedia,
  getMedia,
  getMediaByPath,
  createMedia,
  updateMedia,
  publishMedia,
  setMediaVariants,
  unpublishMedia,
  publishIfScheduled,
  deleteMedia,
  listAllCategories,
  upsertCategory,
  deleteCategory,
  listAllAuthors,
  upsertAuthor,
  deleteAuthor,
  listAllTags,
  createTag,
  deleteTag,
  listAllBreaking,
  upsertBreaking,
  deleteBreaking,
  listSubscribers,
  updateSubscriberStatus,
  createSubscriber,
  confirmSubscriber,
  unsubscribeSubscriber,
  updateSettings,
  getAnalytics,
  listAudit,
  listEditorRoles,
  upsertEditorRole,
  removeEditorRole,
  logAudit,
};
