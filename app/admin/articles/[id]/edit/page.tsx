import { notFound } from "next/navigation";

import { ArticleForm } from "@/components/admin/article-form";
import { RevisionsPanel } from "@/components/admin/revisions-panel";

import { requireUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { previewToken } from "@/lib/preview";

const SAVED: Record<string, string> = {
  save: "Draft saved.",
  review: "Submitted for editorial review.",
  publish: "Published. Media was promoted before the article became public.",
  schedule: "Scheduled. The cron job will publish it after media promotion.",
  archive: "Archived and public media withdrawn.",
};

export default async function EditArticlePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const { saved } = await searchParams;
  const repo = await getRepository();
  const article = await repo.getArticleById(id);
  if (!article) notFound();

  const [categories, authors, tags, media, featured, og, revisions, tagIds] = await Promise.all([
    repo.listAllCategories(),
    repo.listAllAuthors(),
    repo.listAllTags(),
    repo.listMedia({ perPage: 100 }),
    article.featuredMediaId ? repo.getMedia(article.featuredMediaId) : Promise.resolve(null),
    article.seo.ogMediaId ? repo.getMedia(article.seo.ogMediaId) : Promise.resolve(null),
    repo.listRevisions(article.id),
    repo.listArticleTagIds(article.id),
  ]);

  const message = saved ? SAVED[saved] : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker">{article.status.replace("_", " ")} · /news/{article.slug}</p>
          <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">{article.headline}</h1>
        </div>
      </div>

      {message && (
        <p className="border border-green-300 bg-green-50 px-3 py-2 text-[13px] text-green-900">{message}</p>
      )}

      <ArticleForm
        article={article}
        featuredMedia={featured}
        ogMedia={og}
        tagIds={tagIds}
        categories={categories}
        authors={authors}
        tags={tags}
        media={media.items}
        role={user.role}
        previewUrl={`/preview/${article.id}/${previewToken(article.id, article.updatedAt)}`}
      />

      <RevisionsPanel revisions={revisions} />
    </div>
  );
}
