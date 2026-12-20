import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS } from "@/content/defaults";
import { deriveContent } from "@/lib/articles/derive";
import { canonicalArticleSlug } from "@/lib/site";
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
  MediaRights,
  Paginated,
  Revision,
  SiteSettings,
  Subscriber,
  Tag,
  ViewStats,
} from "@/lib/types";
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

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function fail(context: string, error: { message: string } | null): never {
  throw new Error(`[news:${context}] ${error?.message ?? "Unknown database error"}`);
}

function mapCategory(row: Row): Category {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    position: row.position,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAuthor(row: Row): Author {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    title: row.title,
    bio: row.bio,
    email: null,
    avatarUrl: row.avatar_url,
    userId: row.user_id,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMedia(row: Row): MediaAsset {
  return {
    id: row.id,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    bytes: row.bytes,
    altText: row.alt_text,
    caption: row.caption,
    credit: row.credit,
    creditUrl: row.credit_url,
    sourceUrl: row.source_url,
    rights: row.rights as MediaRights,
    rightsNote: row.rights_note,
    eventDate: row.event_date,
    variants: row.variants ?? {},
    isPublic: row.is_public,
    servePrivateDerivatives: row.serve_private_derivatives,
    publishedAt: row.published_at,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTag(row: Row): Tag {
  return { id: row.id, slug: row.slug, name: row.name, createdAt: row.created_at };
}

function mapArticle(row: Row): Article {
  return {
    id: row.id,
    slug: row.slug,
    headline: row.headline,
    standfirst: row.standfirst,
    editorialDisclosure: row.editorial_disclosure ?? null,
    categoryId: row.category_id,
    secondaryCategoryIds: row.secondary_category_ids ?? [],
    authorId: row.author_id,
    status: row.status as ArticleStatus,
    featuredMediaId: row.featured_media_id,
    contentJson: row.content_json,
    contentHtml: row.content_html,
    plainText: row.plain_text,
    readingMinutes: row.reading_minutes,
    isFeatured: row.is_featured,
    isEditorsPick: row.is_editors_pick,
    isBreakingCandidate: row.is_breaking,
    seo: {
      title: row.seo_title,
      description: row.seo_description,
      canonicalUrl: row.canonical_url,
      noindex: row.noindex,
      ogMediaId: row.og_media_id,
    },
    correctionNote: row.correction_note,
    correctedAt: row.corrected_at,
    editorialModifiedAt: row.editorial_modified_at ?? null,
    importSourceUrl: row.import_source_url,
    viewCount: row.view_count,
    publishedAt: row.published_at,
    scheduledFor: row.scheduled_for,
    scheduledRevision: row.scheduled_revision,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapBreaking(row: Row): BreakingStory {
  return {
    id: row.id,
    text: row.text,
    articleId: row.article_id,
    url: row.url,
    priority: row.priority,
    isActive: row.is_active,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    articleSlug: row.news_articles?.slug ?? null,
  };
}

function mapSubscriber(row: Row): Subscriber {
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    consentVersion: row.consent_version,
    consentAt: row.consent_at,
    confirmedAt: row.confirmed_at,
    unsubscribedAt: row.unsubscribed_at,
    source: row.source,
    createdAt: row.created_at,
  };
}

function mapRevision(row: Row): Revision {
  return {
    id: row.id,
    articleId: row.article_id,
    revisionNo: row.revision_no,
    snapshot: row.snapshot,
    note: row.note,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[%_,]/g, (match) => `\\${match}`);
}

async function attachViews(client: SupabaseClient, rows: Row[]): Promise<ArticleView[]> {
  if (!rows.length) return [];

  const categoryIds = Array.from(new Set(rows.flatMap((row) => [row.category_id, ...(row.secondary_category_ids ?? [])]).filter(Boolean)));
  const authorIds = Array.from(new Set(rows.map((row) => row.author_id).filter(Boolean)));
  const mediaIds = Array.from(
    new Set(rows.flatMap((row) => [row.featured_media_id, row.og_media_id]).filter(Boolean)),
  );
  const articleIds = rows.map((row) => row.id);

  const [categories, authors, media, links] = await Promise.all([
    categoryIds.length
      ? client.from("news_categories").select("*").in("id", categoryIds)
      : Promise.resolve({ data: [], error: null }),
    authorIds.length
      ? client.from("news_authors").select("*").in("id", authorIds)
      : Promise.resolve({ data: [], error: null }),
    mediaIds.length
      ? client.from("news_media").select("*").in("id", mediaIds)
      : Promise.resolve({ data: [], error: null }),
    client.from("news_article_tags").select("article_id, tag_id, news_tags(*)").in("article_id", articleIds),
  ]);

  if (categories.error) fail("articles.categories", categories.error);
  if (authors.error) fail("articles.authors", authors.error);
  if (media.error) fail("articles.media", media.error);
  if (links.error) fail("article_tags", links.error);

  const categoryMap = new Map((categories.data ?? []).map((row: Row) => [row.id, mapCategory(row)]));
  const authorMap = new Map((authors.data ?? []).map((row: Row) => [row.id, mapAuthor(row)]));
  const mediaMap = new Map((media.data ?? []).map((row: Row) => [row.id, mapMedia(row)]));
  const tagMap = new Map<string, Tag[]>();
  for (const link of links.data ?? []) {
    const tag = (link as Row).news_tags;
    if (!tag) continue;
    const list = tagMap.get((link as Row).article_id) ?? [];
    list.push(mapTag(tag));
    tagMap.set((link as Row).article_id, list);
  }

  return rows.map((row) => {
    const article = mapArticle(row);
    const category = categoryMap.get(row.category_id) ?? {
      id: row.category_id,
      slug: "uncategorised",
      name: "Uncategorised",
      description: null,
      seoTitle: null,
      seoDescription: null,
      position: 999,
      isActive: false,
      createdAt: article.createdAt,
      updatedAt: article.updatedAt,
    };
    return {
      ...article,
      category,
      secondaryCategories: (article.secondaryCategoryIds ?? []).flatMap((id) => {
        const extra = categoryMap.get(id);
        return extra?.isActive ? [extra] : [];
      }),
      author: row.author_id ? (authorMap.get(row.author_id) ?? null) : null,
      featuredMedia: row.featured_media_id ? (mediaMap.get(row.featured_media_id) ?? null) : null,
      ogMedia: row.og_media_id ? (mediaMap.get(row.og_media_id) ?? null) : null,
      tags: tagMap.get(row.id) ?? [],
    };
  });
}

/* -------------------------------------------------------------------------- */

export function createSupabaseRepository(client: SupabaseClient, admin?: SupabaseClient): NewsRepository {
  const publishedNow = () => new Date().toISOString();

  async function listPublishedArticles(query: ArticleListQuery = {}): Promise<Paginated<ArticleView>> {
    const page = query.page ?? 1;
    const perPage = Math.min(50, query.perPage ?? 12);
    const from = (page - 1) * perPage;

    const selection: string = query.tagSlug ? "*,news_article_tags!inner(tag_id)" : "*";
    let builder = client
      .from("news_articles")
      .select(selection, { count: "exact" })
      .eq("status", "published")
      .not("published_at", "is", null)
      .lte("published_at", query.asOf ?? publishedNow());

    if (query.categorySlug) {
      const { data: category } = await client
        .from("news_categories")
        .select("id")
        .eq("slug", query.categorySlug)
        .eq("is_active", true)
        .maybeSingle();
      if (!category) return { items: [], total: 0, page, perPage, totalPages: 1 };
      builder = builder.or(`category_id.eq.${category.id},secondary_category_ids.cs.{${category.id}}`);
    }

    if (query.authorSlug) {
      const { data: author } = await client.from("news_authors").select("id").eq("slug", query.authorSlug).maybeSingle();
      if (!author) return { items: [], total: 0, page, perPage, totalPages: 1 };
      builder = builder.eq("author_id", author.id);
    }

    if (query.tagSlug) {
      const { data: tag } = await client.from("news_tags").select("id").eq("slug", query.tagSlug).maybeSingle();
      if (!tag) return { items: [], total: 0, page, perPage, totalPages: 1 };
      builder = builder.eq("news_article_tags.tag_id", tag.id);
    }

    if (query.featured) builder = builder.eq("is_featured", true);
    if (query.editorsPick) builder = builder.eq("is_editors_pick", true);
    if (query.excludeId) builder = builder.neq("id", query.excludeId);
    if (query.since) builder = builder.gte("published_at", query.since);
    if (query.q) {
      const term = escapeLike(query.q.trim());
      if (term) builder = builder.or(`headline.ilike.%${term}%,standfirst.ilike.%${term}%,plain_text.ilike.%${term}%`);
    }

    const order = query.order ?? "newest";
    builder =
      order === "views"
        ? builder.order("view_count", { ascending: false })
        : builder
            .order("published_at", { ascending: order === "oldest" })
            .order("created_at", { ascending: order === "oldest" })
            .order("id", { ascending: true });

    const { data, count, error } = await builder.range(from, from + perPage - 1);
    if (error) fail("articles.public", error);

    return {
      items: await attachViews(client, (data ?? []) as unknown as Row[]),
      total: count ?? 0,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / perPage)),
    };
  }

  async function getPublishedArticleBySlug(slug: string): Promise<ArticleView | null> {
    const { data, error } = await client
      .from("news_articles")
      .select("*")
      .eq("slug", slug)
      .eq("status", "published")
      .lte("published_at", publishedNow())
      .maybeSingle();
    if (error) fail("article.get", error);
    if (!data) return null;
    const [view] = await attachViews(client, [data]);
    return view ?? null;
  }

  async function listCanonicalDependents(slug: string): Promise<string[]> {
    const { data, error } = await client.from("news_articles").select("slug,canonical_url").eq("status", "published")
      .lte("published_at", publishedNow()).ilike("canonical_url", "%/news/" + slug + "%");
    if (error) fail("articles.canonicalDependents", error);
    return (data ?? []).filter((row) => row.slug !== slug && canonicalArticleSlug(row.canonical_url) === slug).map((row) => row.slug);
  }

  async function isMediaInPublishedArticle(id: string): Promise<boolean> {
    const published = () => client.from("news_articles").select("id").eq("status", "published").lte("published_at", publishedNow()).limit(1);
    const results = await Promise.all([
      published().or("featured_media_id.eq." + id + ",og_media_id.eq." + id),
      published().contains("content_json", { content: [{ type: "figure", attrs: { mediaId: id } }] }),
    ]);
    for (const result of results) {
      if (result.error) fail("article.mediaReferences", result.error);
    }
    return results.some(({ data }) => Boolean(data?.length));
  }

  async function listRelatedArticles(article: ArticleView, limit = 3): Promise<ArticleView[]> {
    const { data, error } = await client
      .from("news_articles")
      .select("*")
      .eq("status", "published")
      .eq("category_id", article.categoryId)
      .neq("id", article.id)
      .lte("published_at", publishedNow())
      .order("published_at", { ascending: false })
      .limit(limit);
    if (error) fail("articles.related", error);
    const related = await attachViews(client, data ?? []);
    if (related.length >= limit) return related;

    const { data: fill } = await client
      .from("news_articles")
      .select("*")
      .eq("status", "published")
      .neq("id", article.id)
      .neq("category_id", article.categoryId)
      .lte("published_at", publishedNow())
      .order("published_at", { ascending: false })
      .limit(limit - related.length);
    return [...related, ...(await attachViews(client, fill ?? []))];
  }

  async function listDiscoveryArticles({ asOf, since, after, includeTags }: DiscoveryQuery): Promise<DiscoveryArticle[]> {
    const fields = "id,slug,headline,published_at,editorial_modified_at,canonical_url,noindex,category_id,secondary_category_ids,author_id";
    let query = client.from("news_articles")
      .select(includeTags ? fields + ",news_article_tags(tag_id)" : fields)
      .eq("status", "published")
      .lte("published_at", asOf);
    if (since) query = query.gte("published_at", since);
    if (after) {
      query = query.or("published_at.lt." + after.publishedAt
        + ",and(published_at.eq." + after.publishedAt + ",id.lt." + after.id + ")");
    }

    const { data, error } = await query.order("published_at", { ascending: false }).order("id", { ascending: false }).limit(100);
    if (error) fail("articles.discovery", error);
    return (data as unknown as Row[] | null ?? []).map((row) => ({
      id: row.id,
      slug: row.slug,
      headline: row.headline,
      publishedAt: row.published_at,
      editorialModifiedAt: row.editorial_modified_at,
      seo: { canonicalUrl: row.canonical_url, noindex: row.noindex },
      categoryId: row.category_id,
      secondaryCategoryIds: row.secondary_category_ids ?? [],
      authorId: row.author_id,
      tagIds: (row.news_article_tags ?? []).map((tag: Row) => tag.tag_id),
    }));
  }

  async function listPublishedSlugs() {
    const { data, error } = await client
      .from("news_articles")
      .select("slug, updated_at, published_at")
      .eq("status", "published")
      .lte("published_at", publishedNow())
      .order("published_at", { ascending: false })
      .limit(5000);
    if (error) fail("articles.slugs", error);
    return (data ?? []).map((row: Row) => ({ slug: row.slug, updatedAt: row.updated_at, publishedAt: row.published_at }));
  }

  async function listCategories(includeInactive = false): Promise<Category[]> {
    let builder = client.from("news_categories").select("*").order("position").order("name");
    if (!includeInactive) builder = builder.eq("is_active", true);
    const { data, error } = await builder;
    if (error) fail("categories.list", error);
    return (data ?? []).map(mapCategory);
  }

  async function getCategoryBySlug(slug: string): Promise<Category | null> {
    const { data, error } = await client.from("news_categories").select("*").eq("slug", slug).eq("is_active", true).maybeSingle();
    if (error) fail("categories.get", error);
    return data ? mapCategory(data) : null;
  }

  async function listTags(): Promise<Tag[]> {
    const { data, error } = await client.from("news_tags").select("*").order("name");
    if (error) fail("tags.list", error);
    return (data ?? []).map(mapTag);
  }

  async function getTagBySlug(slug: string): Promise<Tag | null> {
    const { data, error } = await client.from("news_tags").select("*").eq("slug", slug).maybeSingle();
    if (error) fail("tags.get", error);
    return data ? mapTag(data) : null;
  }

  async function listAuthors(): Promise<Author[]> {
    const { data, error } = await client.from("news_authors").select("*").eq("is_active", true).order("name");
    if (error) fail("authors.list", error);
    return (data ?? []).map(mapAuthor);
  }

  async function getAuthorBySlug(slug: string): Promise<Author | null> {
    const { data, error } = await client.from("news_authors").select("*").eq("slug", slug).eq("is_active", true).maybeSingle();
    if (error) fail("authors.get", error);
    return data ? mapAuthor(data) : null;
  }

  async function listBreakingStories(): Promise<BreakingStory[]> {
    const { data, error } = await client
      .from("news_breaking_stories")
      .select("*, news_articles(slug)")
      .eq("is_active", true)
      .lte("starts_at", publishedNow())
      .order("priority", { ascending: false })
      .limit(8);
    if (error) fail("breaking.list", error);
    return (data ?? [])
      .filter((row: Row) => !row.ends_at || row.ends_at > publishedNow())
      .map(mapBreaking);
  }

  async function recordView(articleId: string): Promise<void> {
    const { error } = await client.rpc("news_record_view", { p_article_id: articleId });
    if (error) fail("views.record", error);
  }

  async function getSettings(): Promise<SiteSettings> {
    const { data } = await client.from("news_settings").select("value").eq("key", "site").maybeSingle();
    return { ...DEFAULT_SETTINGS, ...((data?.value as Partial<SiteSettings>) ?? {}) };
  }

  /* Editorial: articles --------------------------------------------------- */

  async function listAdminArticles(query: AdminArticleQuery = {}): Promise<Paginated<Article>> {
    const page = query.page ?? 1;
    const perPage = Math.min(100, query.perPage ?? 20);
    const from = (page - 1) * perPage;
    let builder = client.from("news_articles").select("*", { count: "exact" });

    if (query.status && query.status !== "all") builder = builder.eq("status", query.status);
    if (query.categoryId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(query.categoryId)) {
      builder = builder.or(`category_id.eq.${query.categoryId},secondary_category_ids.cs.{${query.categoryId}}`);
    }
    if (query.authorId) builder = builder.eq("author_id", query.authorId);
    if (query.q) {
      const term = escapeLike(query.q.trim());
      if (term) builder = builder.or(`headline.ilike.%${term}%,standfirst.ilike.%${term}%,slug.ilike.%${term}%`);
    }

    const { data, count, error } = await builder
      .order("updated_at", { ascending: false })
      .range(from, from + perPage - 1);
    if (error) fail("articles.admin", error);
    return {
      items: (data ?? []).map(mapArticle),
      total: count ?? 0,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / perPage)),
    };
  }

  async function getArticleById(id: string): Promise<Article | null> {
    const { data, error } = await client.from("news_articles").select("*").eq("id", id).maybeSingle();
    if (error) fail("article.byId", error);
    return data ? mapArticle(data) : null;
  }

  async function writeArticle(
    input: ArticleInput,
    status: ArticleStatus,
    actor: Actor,
    existing?: Article,
    draftId?: string,
  ): Promise<Article> {
    const derived = deriveContent(input.contentJson);
    const timestamp = new Date().toISOString();
    if (status === "scheduled" && !(existing?.scheduledFor ?? input.scheduledFor)) {
      throw new ValidationError("Choose a publication time before scheduling an article.");
    }

    const payload = {
      slug: input.slug,
      headline: input.headline,
      standfirst: input.standfirst,
      editorial_disclosure: input.editorialDisclosure,
      category_id: input.categoryId,
      secondary_category_ids: [...new Set(input.secondaryCategoryIds ?? existing?.secondaryCategoryIds ?? [])]
        .filter((id) => id !== input.categoryId),
      author_id: input.authorId,
      status,
      featured_media_id: input.featuredMediaId,
      og_media_id: input.seo.ogMediaId,
      content_json: input.contentJson,
      content_html: derived.contentHtml,
      plain_text: derived.plainText,
      reading_minutes: derived.readingMinutes,
      is_featured: input.isFeatured,
      is_editors_pick: input.isEditorsPick,
      is_breaking: input.isBreakingCandidate,
      seo_title: input.seo.title,
      seo_description: input.seo.description,
      canonical_url: input.seo.canonicalUrl,
      noindex: input.seo.noindex,
      correction_note: input.correctionNote,
      corrected_at: input.correctionNote ? timestamp : null,
      scheduled_for: status === "scheduled" ? (existing?.scheduledFor ?? input.scheduledFor) : null,
      published_at: status === "published" ? (existing?.publishedAt ?? timestamp) : (existing?.publishedAt ?? null),
      updated_by: actor.id,
    };

    const { data, error } = await client.rpc("news_save_article", {
      p_id: existing?.id ?? draftId ?? randomUUID(),
      p_expected_updated_at: existing?.updatedAt ?? null,
      p_payload: { ...payload, import_source_url: input.importSourceUrl ?? null },
      p_tag_ids: [...new Set(input.tagIds)],
      p_actor: actor.id,
    }).single();
    if (error) {
      if (error.code === "23505") throw new ConflictError("Another article already uses that URL slug.");
      if (error.code === "42501") throw new ForbiddenError("The database rejected this change for your role.");
      if (error.code === "40001") throw new ConflictError("The article changed. Reload the latest revision before saving.");
      fail("article.write", error);
    }
    return mapArticle(data as Row);
  }

  async function createArticle(input: ArticleInput, status: ArticleStatus, actor: Actor, id?: string): Promise<Article> {
    if (!["admin", "editor"].includes(actor.role) && !["draft", "review"].includes(status)) {
      throw new ForbiddenError("Contributors can only create drafts or submit them for review.");
    }
    return writeArticle(input, status, actor, undefined, id);
  }

  async function updateArticle(id: string, input: ArticleInput, actor: Actor): Promise<Article> {
    const existing = await getArticleById(id);
    if (!existing) throw new NotFoundError("That article no longer exists.");
    if (
      actor.role === "contributor" &&
      (existing.createdBy !== actor.id || !["draft", "review"].includes(existing.status))
    ) {
      throw new ForbiddenError("Contributors may only edit their own drafts and submissions.");
    }
    return writeArticle(input, existing.status, actor, existing);
  }

  async function setArticleStatus(
    id: string,
    status: ArticleStatus,
    actor: Actor,
    opts: { publishedAt?: string | null; scheduledFor?: string | null; note?: string | null; expectedUpdatedAt?: string } = {},
  ): Promise<Article> {
    const existing = await getArticleById(id);
    if (!existing) throw new NotFoundError("That article no longer exists.");
    if (!["admin", "editor"].includes(actor.role)) {
      const submit = existing.status === "draft" && status === "review";
      const recall = existing.status === "review" && status === "draft";
      if (!(existing.createdBy === actor.id && (submit || recall))) {
        throw new ForbiddenError("Contributors can submit drafts for review but cannot publish or archive them.");
      }
    }
    if (status === "scheduled") {
      const { data, error } = await client.rpc("news_schedule_article", {
        p_id: id,
        p_expected_updated_at: opts.expectedUpdatedAt ?? existing.updatedAt,
        p_schedule: opts.scheduledFor ?? existing.scheduledFor,
        p_actor: actor.id,
        p_note: opts.note ?? "Approved for scheduled publication",
      }).maybeSingle();
      if (error) fail("article.schedule", error);
      if (!data) throw new ValidationError("The article changed. Review the latest draft before scheduling.");
      return mapArticle(data as Row);
    }

    const timestamp = new Date().toISOString();
    let write = client
      .from("news_articles")
      .update({
        status,
        published_at:
          status === "published" ? (opts.publishedAt ?? existing.publishedAt ?? timestamp) : existing.publishedAt,
        scheduled_for:
          status === "published" ? null : existing.scheduledFor,
        scheduled_revision: null,
        updated_by: actor.id,
      })
      .eq("id", id);
    if (opts.expectedUpdatedAt) write = write.eq("updated_at", opts.expectedUpdatedAt);
    const { data, error } = await write.select("*").single();
    if (error) {
      if (opts.expectedUpdatedAt && error.code === "PGRST116") {
        throw new ValidationError("The article changed. Review the latest draft before approving it.");
      }
      if (error.code === "42501") throw new ForbiddenError("The database rejected this change for your role.");
      fail("article.status", error);
    }

    const article = mapArticle(data);
    const { count } = await client
      .from("news_article_revisions")
      .select("revision_no", { count: "exact", head: true })
      .eq("article_id", id);
    await client.from("news_article_revisions").insert({
      article_id: id,
      revision_no: (count ?? 0) + 1,
      snapshot: {
        headline: article.headline,
        standfirst: article.standfirst,
        slug: article.slug,
        status: article.status,
        contentJson: article.contentJson,
        seo: article.seo,
        categoryId: article.categoryId,
        secondaryCategoryIds: article.secondaryCategoryIds,
        authorId: article.authorId,
      },
      note: opts.note ?? `Status changed to ${status}`,
      created_by: actor.id,
    });

    return article;
  }

  async function deleteArticle(id: string, actor: Actor): Promise<void> {
    if (actor.role !== "admin") throw new ForbiddenError("Only administrators can delete articles.");
    const { error } = await client.from("news_articles").delete().eq("id", id);
    if (error) fail("article.delete", error);
  }

  async function listRevisions(articleId: string): Promise<Revision[]> {
    const { data, error } = await client
      .from("news_article_revisions")
      .select("*")
      .eq("article_id", articleId)
      .order("revision_no", { ascending: false })
      .limit(100);
    if (error) fail("revisions.list", error);
    return (data ?? []).map(mapRevision);
  }

  async function listArticleTagIds(articleId: string): Promise<string[]> {
    const { data, error } = await client
      .from("news_article_tags")
      .select("tag_id")
      .eq("article_id", articleId);
    if (error) fail("article.tags.list", error);
    return (data ?? []).map((row: Row) => String(row.tag_id));
  }

  async function createRevision(articleId: string, actor: Actor, note: string | null): Promise<void> {
    const article = await getArticleById(articleId);
    if (!article) throw new NotFoundError("That article no longer exists.");
    const { count } = await client
      .from("news_article_revisions")
      .select("revision_no", { count: "exact", head: true })
      .eq("article_id", articleId);
    await client.from("news_article_revisions").insert({
      article_id: articleId,
      revision_no: (count ?? 0) + 1,
      snapshot: {
        headline: article.headline,
        standfirst: article.standfirst,
        slug: article.slug,
        status: article.status,
        contentJson: article.contentJson,
        seo: article.seo,
        categoryId: article.categoryId,
        secondaryCategoryIds: article.secondaryCategoryIds,
        authorId: article.authorId,
      },
      note,
      created_by: actor.id,
    });
  }

  /* Media ----------------------------------------------------------------- */

  async function listMedia(query: MediaListQuery = {}): Promise<Paginated<MediaAsset>> {
    const page = query.page ?? 1;
    const perPage = Math.min(100, query.perPage ?? 24);
    const from = (page - 1) * perPage;
    let builder = client.from("news_media").select("*", { count: "exact" });
    if (query.rights) builder = builder.eq("rights", query.rights);
    if (query.q) {
      const term = escapeLike(query.q.trim());
      if (term) builder = builder.or(`alt_text.ilike.%${term}%,caption.ilike.%${term}%,credit.ilike.%${term}%`);
    }
    const { data, count, error } = await builder
      .order("created_at", { ascending: false })
      .range(from, from + perPage - 1);
    if (error) fail("media.list", error);
    return {
      items: (data ?? []).map(mapMedia),
      total: count ?? 0,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / perPage)),
    };
  }

  async function getMedia(id: string): Promise<MediaAsset | null> {
    const { data, error } = await client.from("news_media").select("*").eq("id", id).maybeSingle();
    if (error) fail("media.get", error);
    return data ? mapMedia(data) : null;
  }

  async function getMediaByPath(storagePath: string): Promise<MediaAsset | null> {
    const id = storagePath.split("/")[0];
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const asset = await getMedia(id);
    if (!asset) return null;
    const known = [asset.storagePath, ...Object.values(asset.variants).map((variant) => variant?.path)];
    return known.includes(storagePath) ? asset : null;
  }

  async function createMedia(asset: MediaAsset, actor: Actor): Promise<MediaAsset> {
    const { data, error } = await client
      .from("news_media")
      .insert({
        id: asset.id,
        storage_path: asset.storagePath,
        mime_type: asset.mimeType,
        width: asset.width,
        height: asset.height,
        bytes: asset.bytes,
        alt_text: asset.altText,
        caption: asset.caption,
        credit: asset.credit,
        credit_url: asset.creditUrl,
        source_url: asset.sourceUrl,
        rights: asset.rights,
        rights_note: asset.rightsNote,
        event_date: asset.eventDate,
        variants: asset.variants,
        is_public: asset.isPublic,
        uploaded_by: actor.id,
      })
      .select("*")
      .single();
    if (error) fail("media.create", error);
    return mapMedia(data);
  }

  async function updateMedia(id: string, input: MediaInput, actor: Actor): Promise<MediaAsset> {
    const { data, error } = await client
      .from("news_media")
      .update({
        alt_text: input.altText,
        caption: input.caption,
        credit: input.credit,
        credit_url: input.creditUrl,
        source_url: input.sourceUrl,
        rights: input.rights,
        rights_note: input.rightsNote,
        event_date: input.eventDate,
        is_public: input.isPublic,
        published_at: input.isPublic ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      if (error.code === "42501") throw new ForbiddenError("You cannot edit this media item.");
      fail("media.update", error);
    }
    return mapMedia(data);
  }

  async function publishMedia(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const db = admin;
    if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to publish media.");
    const { data, error } = await db
      .from("news_media")
      .update({ is_public: true, published_at: new Date().toISOString() })
      .in("id", ids)
      .is("published_at", null)
      .select("id");
    if (error) fail("media.publish", error);
    void data;
  }

  async function setMediaVariants(id: string, variants: MediaAsset["variants"]): Promise<void> {
    const db = admin;
    if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to promote media.");
    const { error } = await db.from("news_media").update({ variants }).eq("id", id);
    if (error) fail("media.variants", error);
  }

  async function unpublishMedia(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const db = admin;
    if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to withdraw media.");
    const { error } = await db
      .from("news_media")
      .update({ is_public: false, published_at: null, serve_private_derivatives: false })
      .in("id", ids);
    if (error) fail("media.unpublish", error);
  }

  async function publishIfScheduled(id: string, expected: ScheduledPublication): Promise<Article | null> {
    if (!admin) throw new Error("Scheduled publication requires the server service role.");
    const { data, error } = await admin.rpc("news_publish_scheduled", {
      p_id: id,
      p_schedule: expected.scheduledFor,
      p_expected_updated_at: expected.expectedUpdatedAt,
      p_revision: expected.revision,
      p_assets: expected.media.map(({ id, updatedAt }) => ({ id, updated_at: updatedAt })),
    }).maybeSingle();
    if (error) fail("article.publishIfScheduled", error);
    return data ? mapArticle(data as Row) : null;
  }

  async function deleteMedia(id: string, actor: Actor): Promise<void> {
    if (!["admin", "editor"].includes(actor.role)) throw new ForbiddenError("Only editors can delete media.");
    const { count } = await client
      .from("news_articles")
      .select("id", { count: "exact", head: true })
      .or(`featured_media_id.eq.${id},og_media_id.eq.${id}`);
    if ((count ?? 0) > 0) throw new ConflictError("This image is used by an article. Remove it there first.");
    const { error } = await client.from("news_media").delete().eq("id", id);
    if (error) fail("media.delete", error);
  }

  /* Taxonomy and desks ---------------------------------------------------- */

  async function listAllCategories(): Promise<Category[]> {
    return listCategories(true);
  }

  async function upsertCategory(input: CategoryInput, id: string | null, actor: Actor): Promise<Category> {
    if (!["admin", "editor"].includes(actor.role)) throw new ForbiddenError("Only editors can manage categories.");
    const payload = {
      slug: input.slug,
      name: input.name,
      description: input.description,
      seo_title: input.seoTitle,
      seo_description: input.seoDescription,
      position: input.position,
      is_active: input.isActive,
    };
    const query = id
      ? client.from("news_categories").update(payload).eq("id", id)
      : client.from("news_categories").insert(payload);
    const { data, error } = await query.select("*").single();
    if (error) {
      if (error.code === "23505") throw new ConflictError("Another category already uses that slug.");
      fail("category.upsert", error);
    }
    return mapCategory(data);
  }

  async function deleteCategory(id: string, actor: Actor): Promise<void> {
    if (!["admin", "editor"].includes(actor.role)) throw new ForbiddenError("Only editors can manage categories.");
    const { count } = await client
      .from("news_articles")
      .select("id", { count: "exact", head: true })
      .eq("category_id", id);
    if ((count ?? 0) > 0) throw new ConflictError("Move or archive the articles in this category first.");
    const { error } = await client.from("news_categories").delete().eq("id", id);
    if (error) fail("category.delete", error);
  }

  async function listAllAuthors(): Promise<Author[]> {
    const { data, error } = await client.from("news_authors").select("*").order("name");
    if (error) fail("authors.all", error);
    return (data ?? []).map(mapAuthor);
  }

  async function upsertAuthor(input: AuthorInput, id: string | null, actor: Actor): Promise<Author> {
    if (!["admin", "editor"].includes(actor.role)) throw new ForbiddenError("Only editors can manage authors.");
    const payload = {
      slug: input.slug,
      name: input.name,
      title: input.title,
      bio: input.bio,
      avatar_url: input.avatarUrl,
      is_active: input.isActive,
    };
    const query = id
      ? client.from("news_authors").update(payload).eq("id", id)
      : client.from("news_authors").insert(payload);
    const { data, error } = await query.select("*").single();
    if (error) {
      if (error.code === "23505") throw new ConflictError("Another author already uses that slug.");
      fail("author.upsert", error);
    }
    return mapAuthor(data);
  }

  async function deleteAuthor(id: string, actor: Actor): Promise<void> {
    if (!["admin", "editor"].includes(actor.role)) throw new ForbiddenError("Only editors can manage authors.");
    const { count } = await client
      .from("news_articles")
      .select("id", { count: "exact", head: true })
      .eq("author_id", id);
    if ((count ?? 0) > 0) throw new ConflictError("Reassign this author's articles before deleting the profile.");
    const { error } = await client.from("news_authors").delete().eq("id", id);
    if (error) fail("author.delete", error);
  }

  async function listAllTags(): Promise<Tag[]> {
    const { data, error } = await client.from("news_tags").select("*").order("name");
    if (error) fail("tags.all", error);
    return (data ?? []).map(mapTag);
  }

  async function createTag(name: string, actor: Actor): Promise<Tag> {
    if (!["admin", "editor"].includes(actor.role)) throw new ForbiddenError("Only editors can manage tags.");
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const { data, error } = await client
      .from("news_tags")
      .upsert({ slug, name }, { onConflict: "slug" })
      .select("*")
      .single();
    if (error) fail("tag.create", error);
    return mapTag(data);
  }

  async function deleteTag(id: string, actor: Actor): Promise<void> {
    if (!["admin", "editor"].includes(actor.role)) throw new ForbiddenError("Only editors can manage tags.");
    const { error } = await client.from("news_tags").delete().eq("id", id);
    if (error) fail("tag.delete", error);
  }

  /* Breaking news --------------------------------------------------------- */

  async function listAllBreaking(): Promise<BreakingStory[]> {
    const { data, error } = await client
      .from("news_breaking_stories")
      .select("*, news_articles(slug)")
      .order("priority", { ascending: false });
    if (error) fail("breaking.all", error);
    return (data ?? []).map(mapBreaking);
  }

  async function upsertBreaking(input: BreakingInput, id: string | null, actor: Actor): Promise<BreakingStory> {
    if (!["admin", "editor"].includes(actor.role)) {
      throw new ForbiddenError("Only editors can manage the breaking-news ticker.");
    }
    const payload = {
      text: input.text,
      article_id: input.articleId,
      url: input.url,
      priority: input.priority,
      is_active: input.isActive,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      created_by: actor.id,
    };
    const query = id
      ? client.from("news_breaking_stories").update(payload).eq("id", id)
      : client.from("news_breaking_stories").insert(payload);
    const { data, error } = await query.select("*, news_articles(slug)").single();
    if (error) fail("breaking.upsert", error);
    return mapBreaking(data);
  }

  async function deleteBreaking(id: string, actor: Actor): Promise<void> {
    if (!["admin", "editor"].includes(actor.role)) {
      throw new ForbiddenError("Only editors can manage the breaking-news ticker.");
    }
    const { error } = await client.from("news_breaking_stories").delete().eq("id", id);
    if (error) fail("breaking.delete", error);
  }

  /* Newsletter ------------------------------------------------------------ */

  function adminClient(): SupabaseClient {
    if (!admin) {
      throw new ValidationError(
        "Newsletter operations require a server service-role key. Configure SUPABASE_SERVICE_ROLE_KEY.",
      );
    }
    return admin;
  }

  async function listSubscribers(
    query: { page?: number; perPage?: number; status?: Subscriber["status"] } = {},
  ): Promise<Paginated<Subscriber>> {
    const page = query.page ?? 1;
    const perPage = Math.min(200, query.perPage ?? 50);
    const from = (page - 1) * perPage;
    let builder = client
      .from("news_subscribers")
      .select(
        "id, email, status, consent_version, consent_at, confirmed_at, unsubscribed_at, source, created_at",
        { count: "exact" },
      );
    if (query.status) builder = builder.eq("status", query.status);
    const { data, count, error } = await builder
      .order("created_at", { ascending: false })
      .range(from, from + perPage - 1);
    if (error) fail("subscribers.list", error);
    return {
      items: (data ?? []).map(mapSubscriber),
      total: count ?? 0,
      page,
      perPage,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / perPage)),
    };
  }

  async function updateSubscriberStatus(
    id: string,
    status: Subscriber["status"],
    actor: Actor,
  ): Promise<void> {
    if (!["admin", "editor"].includes(actor.role)) {
      throw new ForbiddenError("Only editors can manage subscribers.");
    }
    const { error } = await client
      .from("news_subscribers")
      .update({ status, unsubscribed_at: status === "unsubscribed" ? new Date().toISOString() : null })
      .eq("id", id);
    if (error) fail("subscriber.update", error);
  }

  async function createSubscriber(input: {
    email: string;
    consentVersion: string;
    source: string | null;
    ipHash: string | null;
    userAgent: string | null;
  }): Promise<{ confirmToken: string; unsubscribeToken: string }> {
    const db = adminClient();
    const confirmToken = randomBytes(32).toString("base64url");
    const unsubscribeToken = randomBytes(32).toString("base64url");
    const email = input.email.trim().toLowerCase();
    const timestamp = new Date().toISOString();

    const { data: existing } = await db
      .from("news_subscribers")
      .select("id, status")
      .ilike("email", email)
      .maybeSingle();

    const record = {
      email,
      status: existing?.status === "confirmed" ? "confirmed" : "pending",
      consent_version: input.consentVersion,
      consent_at: timestamp,
      unsubscribed_at: null,
      confirmation_token_hash: hashToken(confirmToken),
      unsubscribe_token_hash: hashToken(unsubscribeToken),
      ip_hash: input.ipHash,
      user_agent: input.userAgent,
      source: input.source,
    };

    const { error } = existing
      ? await db.from("news_subscribers").update(record).eq("id", existing.id)
      : await db.from("news_subscribers").insert(record);
    if (error) fail("subscriber.create", error);

    return { confirmToken, unsubscribeToken };
  }

  async function confirmSubscriber(token: string): Promise<"confirmed" | "already" | "invalid"> {
    const db = adminClient();
    const { data } = await db
      .from("news_subscribers")
      .select("id, status")
      .eq("confirmation_token_hash", hashToken(token))
      .maybeSingle();
    if (!data) return "invalid";
    if (data.status === "confirmed") return "already";
    const { error } = await db
      .from("news_subscribers")
      .update({ status: "confirmed", confirmed_at: new Date().toISOString(), confirmation_token_hash: null })
      .eq("id", data.id);
    if (error) fail("subscriber.confirm", error);
    return "confirmed";
  }

  async function unsubscribeSubscriber(token: string): Promise<boolean> {
    const db = adminClient();
    const { data } = await db
      .from("news_subscribers")
      .select("id")
      .eq("unsubscribe_token_hash", hashToken(token))
      .maybeSingle();
    if (!data) return false;
    const { error } = await db
      .from("news_subscribers")
      .update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) fail("subscriber.unsubscribe", error);
    return true;
  }

  /* Settings, analytics, audit, roles ------------------------------------- */

  async function updateSettings(patch: Partial<SiteSettings>, actor: Actor): Promise<SiteSettings> {
    if (actor.role !== "admin") throw new ForbiddenError("Only administrators can change site settings.");
    const current = await getSettings();
    const next = { ...current, ...patch };
    const { error } = await client
      .from("news_settings")
      .upsert({ key: "site", value: next, is_public: true, updated_by: actor.id }, { onConflict: "key" });
    if (error) fail("settings.update", error);
    return next;
  }

  async function getAnalytics(): Promise<ViewStats> {
    const today = new Date();
    const iso = (daysAgo: number) => {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - daysAgo);
      return date.toISOString().slice(0, 10);
    };
    const from7 = iso(6);
    const from30 = iso(29);

    const { data: views, error } = await client
      .from("news_article_daily_views")
      .select("article_id, day, views")
      .gte("day", from30)
      .limit(20000);
    if (error) fail("analytics.views", error);

    const rows = views ?? [];
    const totalLast30 = rows.reduce((sum: number, row: Row) => sum + row.views, 0);
    const totalLast7 = rows
      .filter((row: Row) => row.day >= from7)
      .reduce((sum: number, row: Row) => sum + row.views, 0);

    const byArticle = new Map<string, number>();
    for (const row of rows) byArticle.set(row.article_id, (byArticle.get(row.article_id) ?? 0) + row.views);
    const top = Array.from(byArticle.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const headlines = new Map<string, { headline: string; slug: string }>();
    if (top.length) {
      const { data: articles } = await client
        .from("news_articles")
        .select("id, headline, slug")
        .in("id", top.map(([id]) => id));
      for (const article of articles ?? []) {
        headlines.set(article.id, { headline: article.headline, slug: article.slug });
      }
    }

    const [confirmed, pending, unsubscribed, published, drafts] = await Promise.all([
      client.from("news_subscribers").select("id", { count: "exact", head: true }).eq("status", "confirmed"),
      client.from("news_subscribers").select("id", { count: "exact", head: true }).eq("status", "pending"),
      client.from("news_subscribers").select("id", { count: "exact", head: true }).eq("status", "unsubscribed"),
      client.from("news_articles").select("id", { count: "exact", head: true }).eq("status", "published"),
      client.from("news_articles").select("id", { count: "exact", head: true }).in("status", ["draft", "review"]),
    ]);

    return {
      totalViews: totalLast30,
      viewsLast7Days: totalLast7,
      viewsLast30Days: totalLast30,
      topArticles: top.map(([articleId, views]) => ({
        articleId,
        headline: headlines.get(articleId)?.headline ?? "Deleted article",
        slug: headlines.get(articleId)?.slug ?? "",
        views,
      })),
      subscribers: {
        confirmed: confirmed.count ?? 0,
        pending: pending.count ?? 0,
        unsubscribed: unsubscribed.count ?? 0,
      },
      publishedCount: published.count ?? 0,
      draftCount: drafts.count ?? 0,
    };
  }

  async function listAudit(limit = 100, photoDecision?: { articleId: string; mediaId: string }): Promise<AuditEntry[]> {
    let builder = client.from("news_audit_logs").select("*");
    if (photoDecision) {
      builder = builder.eq("entity_type", "article").eq("entity_id", photoDecision.articleId)
        .eq("action", "publishing.source_photo_approved").contains("metadata", { mediaId: photoDecision.mediaId, rights: "fair-dealing" });
    }
    const { data, error } = await builder.order("created_at", { ascending: false })
      .limit(Math.min(500, limit));
    if (error) fail("audit.list", error);
    return (data ?? []).map((row: Row) => ({
      id: row.id,
      actorId: row.actor_id,
      actorEmail: row.actor_email,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      summary: row.summary,
      metadata: row.metadata ?? {},
      createdAt: row.created_at,
    }));
  }

  async function listEditorRoles(): Promise<(Actor & { displayName: string; isActive: boolean })[]> {
    const { data, error } = await client.from("news_editor_roles").select("*").order("created_at");
    if (error) fail("roles.list", error);
    return (data ?? []).map((row: Row) => ({
      id: row.user_id,
      email: "",
      role: row.role as EditorRole,
      displayName: row.display_name,
      isActive: row.is_active,
    }));
  }

  async function upsertEditorRole(
    userId: string,
    role: EditorRole,
    displayName: string,
    actor: Actor,
  ): Promise<void> {
    if (actor.role !== "admin") throw new ForbiddenError("Only administrators can manage newsroom roles.");
    const { error } = await client
      .from("news_editor_roles")
      .upsert(
        { user_id: userId, role, display_name: displayName, is_active: true },
        { onConflict: "user_id" },
      );
    if (error) fail("roles.upsert", error);
  }

  async function removeEditorRole(userId: string, actor: Actor): Promise<void> {
    if (actor.role !== "admin") throw new ForbiddenError("Only administrators can manage newsroom roles.");
    const { error } = await client.from("news_editor_roles").delete().eq("user_id", userId);
    if (error) fail("roles.delete", error);
  }

  async function logAudit(entry: Omit<AuditEntry, "id" | "createdAt">): Promise<void> {
    const db = admin ?? client;
    const { error } = await db.from("news_audit_logs").insert({
      actor_id: entry.actorId,
      actor_email: entry.actorEmail,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      summary: entry.summary,
      metadata: entry.metadata,
    });
    if (error) console.error("[news:audit] failed to write audit entry", error.message);
  }

  return {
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
}
