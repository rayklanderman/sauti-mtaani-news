"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { resolveArticleCanonical } from "@/lib/article-seo";
import { deriveContent } from "@/lib/articles/derive";
import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { ArticleInput } from "@/lib/data/types";
import { collectMediaIds, publishArticleById, revalidateArticleChange, validateForPublication, withdrawMediaAssets } from "@/lib/publishing";
import type { RichTextDoc } from "@/lib/types";
import { articleFormSchema, fieldErrors, richTextSchema } from "@/lib/validation/schemas";

export interface ArticleActionState {
  errors: Record<string, string>;
  message: string | null;
}

const EMPTY: ArticleActionState = { errors: {}, message: null };
const CAN_PUBLISH = new Set(["admin", "editor"]);

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

export async function saveArticleAction(
  _previous: ArticleActionState,
  formData: FormData,
): Promise<ArticleActionState> {
  const actor = await requireActor();
  const intent = String(formData.get("intent") ?? "save");

  if (["publish", "schedule", "archive"].includes(intent) && !CAN_PUBLISH.has(actor.role)) {
    return { ...EMPTY, message: "Only editors and administrators can publish, schedule or archive." };
  }

  const parsed = articleFormSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { errors: fieldErrors(parsed.error), message: "Check the highlighted fields." };
  }
  const values = parsed.data;

  if (!values.id && intent === "delete") {
    return { ...EMPTY, message: "The article has not been saved yet." };
  }

  let contentJson: RichTextDoc;
  try {
    contentJson = {
      type: "doc",
      content: richTextSchema.parse(JSON.parse(values.contentJson)).content as RichTextDoc["content"],
    };
  } catch {
    return { errors: { contentJson: "The article body could not be read." }, message: null };
  }

  const input: ArticleInput = {
    slug: values.slug,
    headline: values.headline,
    standfirst: values.standfirst,
    editorialDisclosure: values.editorialDisclosure,
    scheduledFor: values.scheduledFor,
    categoryId: values.categoryId,
    secondaryCategoryIds: [...new Set(formData.getAll("secondaryCategoryIds").map(String))]
      .filter((id) => id !== values.categoryId),
    authorId: values.authorId,
    featuredMediaId: values.featuredMediaId,
    ogMediaId: values.ogMediaId,
    contentJson,
    seo: {
      title: values.seoTitle,
      description: values.seoDescription,
      canonicalUrl: values.canonicalUrl,
      noindex: values.noindex,
      ogMediaId: values.ogMediaId,
    },
    correctionNote: values.correctionNote,
    isFeatured: values.isFeatured,
    isEditorsPick: values.isEditorsPick,
    isBreakingCandidate: values.isBreakingCandidate,
    tagIds: [...new Set(formData.getAll("tagIds").map(String).filter(Boolean))],
  };

  try {
    const repo = await getRepository();
    const sections = await repo.listCategories();
    const current = values.id ? await repo.getArticleById(values.id) : null;
    const previousTagIds = current?.status === "published" ? await repo.listArticleTagIds(current.id) : [];
    if (values.id && !current) return { ...EMPTY, message: "That article no longer exists." };
    if (intent === "delete" && current) {
      await repo.deleteArticle(current.id, actor);
      await withdrawMediaAssets(collectMediaIds(current));
      await revalidateArticleChange(repo, current, null, previousTagIds);
      revalidatePath("/admin/articles");
      redirect("/admin/articles");
    }
    if (intent === "archive" && current) {
      const archived = await repo.setArticleStatus(current.id, "archived", actor, { note: "Archived" });
      await withdrawMediaAssets(collectMediaIds(current));
      await revalidateArticleChange(repo, current, archived, previousTagIds);
      revalidatePath("/admin/articles");
      redirect("/admin/articles/" + current.id + "/edit?saved=archive");
    }
    if (intent === "schedule" && (!values.scheduledFor || Date.parse(values.scheduledFor) <= Date.now()
      || (current && !["draft", "review", "scheduled"].includes(current.status)))) {
      return { errors: { scheduledFor: "Choose a future publication time in East Africa Time for an unpublished article." }, message: null };
    }
    if (input.seo.canonicalUrl && input.seo.canonicalUrl !== current?.seo.canonicalUrl) {
      const canonical = await resolveArticleCanonical({ slug: input.slug, seo: input.seo }, (slug) => repo.getPublishedArticleBySlug(slug));
      if (["invalid", "unavailable", "chain"].includes(canonical.reason)) {
        return { errors: { canonicalUrl: "Use the canonical URL of this article or a directly published, indexable story." }, message: null };
      }
    }
    if (!["archive", "delete"].includes(intent)) {
      const active = new Set(sections.filter(({ slug }) => slug !== "latest-news").map(({ id }) => id));
      if (!active.has(input.categoryId)) return { errors: { categoryId: "Choose an active editorial section." }, message: null };
      if (input.secondaryCategoryIds?.some((id) => !active.has(id))) {
        return { errors: { secondaryCategoryIds: "Choose active editorial sections." }, message: null };
      }
    }
    if (current?.status === "published") {
      const checks = await validateForPublication({ ...current, ...input, ...deriveContent(input.contentJson) }, repo);
      if (checks.blocking.length) return { ...EMPTY, message: checks.blocking.join(" ") };
    }
    let article = values.id
      ? await repo.updateArticle(values.id, input, actor)
      : await repo.createArticle(input, "draft", actor);

    if (intent === "review" && article.status === "draft") {
      article = await repo.setArticleStatus(article.id, "review", actor, { note: "Submitted for review" });
    }

    if (intent === "schedule") {
      const checks = await validateForPublication(article, repo);
      if (checks.blocking.length) return { ...EMPTY, message: checks.blocking.join(" ") };
      article = await repo.setArticleStatus(article.id, "scheduled", actor, {
        scheduledFor: values.scheduledFor,
        expectedUpdatedAt: article.updatedAt,
        note: "Scheduled from the newsroom",
      });
    }

    if (intent === "publish" || article.status === "published") {
      await publishArticleById(article.id, actor);
      article = (await repo.getArticleById(article.id)) ?? article;
      const currentMedia = new Set(collectMediaIds(article));
      if (current) await withdrawMediaAssets(collectMediaIds(current).filter((id) => !currentMedia.has(id)));
    }

    await revalidateArticleChange(repo, current, article, previousTagIds);
    revalidatePath("/admin/articles");
    redirect("/admin/articles/" + article.id + "/edit?saved=" + encodeURIComponent(intent));
  } catch (error) {
    if (isRedirect(error)) throw error;
    console.error("[articles] save failed", error);
    return { ...EMPTY, message: error instanceof Error ? error.message : "The article could not be saved." };
  }
}
