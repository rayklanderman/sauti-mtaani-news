"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { ArticleInput } from "@/lib/data/types";
import { collectMediaIds, publishArticleById, withdrawMediaAssets } from "@/lib/publishing";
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
    tagIds: formData.getAll("tagIds").map(String).filter(Boolean),
  };

  try {
    const repo = await getRepository();
    const sections = await repo.listCategories();
    const current = values.id ? await repo.getArticleById(values.id) : null;
    if (!["archive", "delete"].includes(intent)) {
      const active = new Set(sections.filter(({ slug }) => slug !== "latest-news").map(({ id }) => id));
      if (!active.has(input.categoryId)) return { errors: { categoryId: "Choose an active editorial section." }, message: null };
      if (input.secondaryCategoryIds?.some((id) => !active.has(id))) {
        return { errors: { secondaryCategoryIds: "Choose active editorial sections." }, message: null };
      }
    }
    const changedSections = new Set([input.categoryId, ...(input.secondaryCategoryIds ?? []),
      current?.categoryId, ...(current?.secondaryCategoryIds ?? [])]);
    function revalidateSections() {
      for (const section of sections.filter(({ id }) => changedSections.has(id))) revalidatePath("/section/" + section.slug);
    }
    let article = values.id
      ? await repo.updateArticle(values.id, input, actor)
      : await repo.createArticle(input, "draft", actor);

    if (intent === "review" && article.status === "draft") {
      article = await repo.setArticleStatus(article.id, "review", actor, { note: "Submitted for review" });
    }

    if (intent === "schedule") {
      if (!values.scheduledFor) {
        return { errors: { scheduledFor: "Choose a date and time for publication." }, message: null };
      }
      article = await repo.setArticleStatus(article.id, "scheduled", actor, {
        scheduledFor: values.scheduledFor,
        note: "Scheduled from the newsroom",
      });
    }

    if (intent === "publish") {
      // Same shared service as the Publishing Studio: validates media rights
      // and duplicates, promotes media, then publishes and verifies the URL.
      await publishArticleById(article.id, actor);
      article = (await repo.getArticleById(article.id)) ?? article;
      revalidatePath(`/news/${article.slug}`);
    }

    if (intent === "archive") {
      await withdrawMediaAssets(collectMediaIds(article));
      article = await repo.setArticleStatus(article.id, "archived", actor, { note: "Archived" });
      revalidatePath(`/news/${article.slug}`);
    }

    if (intent === "delete") {
      await repo.deleteArticle(article.id, actor);
      revalidatePath("/admin/articles");
      revalidatePath("/");
      revalidatePath("/latest");
      revalidateSections();
      redirect("/admin/articles");
    }

    revalidatePath("/admin/articles");
    revalidatePath("/");
    revalidatePath("/latest");
    revalidateSections();
    redirect(`/admin/articles/${article.id}/edit?saved=${encodeURIComponent(intent)}`);
  } catch (error) {
    if (isRedirect(error)) throw error;
    console.error("[articles] save failed", error);
    return { ...EMPTY, message: error instanceof Error ? error.message : "The article could not be saved." };
  }
}
