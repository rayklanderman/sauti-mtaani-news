import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ArticleContent } from "@/components/editorial/article-content";
import { NewsImage } from "@/components/editorial/news-image";
import { getSessionUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { mediaSrcSet, mediaUrl } from "@/lib/content/media-url";
import { verifyPreviewToken } from "@/lib/preview";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Article preview",
  robots: { index: false, follow: false, nocache: true },
};

type Props = { params: Promise<{ id: string; token: string }> };

export default async function PreviewPage({ params }: Props) {
  const { id, token } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/admin/login?next=${encodeURIComponent(`/preview/${id}/${token}`)}`);

  const repo = await getRepository();
  const article = await repo.getArticleById(id);
  if (!article) notFound();
  if (!verifyPreviewToken(article.id, article.updatedAt, token)) notFound();

  const hero = mediaUrl(article.featuredMediaId ? await repo.getMedia(article.featuredMediaId) : null, "hero");
  const sourceSet = mediaSrcSet(article.featuredMediaId ? await repo.getMedia(article.featuredMediaId) : null);

  return (
    <div>
      <div className="border-b border-amber-300 bg-amber-50">
        <div className="shell flex flex-wrap items-center justify-between gap-3 py-3 text-[12px] text-amber-900">
          <p>
            <strong>Editorial preview.</strong> Status: {article.status}. This page is not public and must not be
            shared outside the newsroom.
          </p>
          <Link href={`/admin/articles/${article.id}`} className="font-semibold underline">
            Back to the editor
          </Link>
        </div>
      </div>

      <article className="shell max-w-4xl py-8">
        <p className="kicker">{article.status}</p>
        <h1 className="mt-2 font-serif text-[38px] leading-[1.06] font-semibold text-navy">{article.headline}</h1>
        {article.standfirst && <p className="mt-3 font-serif text-[20px] leading-7 text-ink-muted">{article.standfirst}</p>}
        <p className="mt-3 text-[12px] text-ink-faint">Last edited {formatDateTime(article.updatedAt)}</p>

        {hero && (
          <NewsImage
            src={hero}
            srcSet={sourceSet}
            alt="Preview of the featured image"
            sizes="(min-width: 1024px) 800px, 100vw"
            className="mt-6 aspect-[3/2]"
          />
        )}

        <div className="mt-8">
          <ArticleContent doc={article.contentJson} featuredMediaId={article.featuredMediaId} />
        </div>
      </article>
    </div>
  );
}
