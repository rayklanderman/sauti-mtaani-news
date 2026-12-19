import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState, Pagination } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { parsePageParam } from "@/lib/utils";
import { canonicalUrl, absoluteUrl } from "@/lib/site";

const PER_PAGE = 24;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { page: pageParam } = await searchParams;
  const page = parsePageParam(pageParam);
  const tag = await (await getRepository()).getTagBySlug(slug);
  if (!tag) return { title: "Topic not found", robots: { index: false } };

  const hasArticles = (await tagArticleCount(slug)).length > 0;
  const indexable = hasArticles && page <= 1;
  return {
    title: page > 1 ? `${tag.name} — reporting — page ${page}` : `${tag.name} — reporting`,
    description: `Reporting on ${tag.name} from Sauti Mtaani News.`,
    alternates: { canonical: canonicalUrl(page > 1 ? `/tag/${tag.slug}?page=${page}` : `/tag/${tag.slug}`) },
    openGraph: {
      url: absoluteUrl(page > 1 ? `/tag/${tag.slug}?page=${page}` : `/tag/${tag.slug}`),
    },
    ...(!indexable ? { robots: { index: false, follow: false } } : {}),
  };
}

async function tagArticleCount(tagSlug: string) {
  const repo = await getRepository();
  const { items } = await repo.listPublishedArticles({ tagSlug, perPage: 1, page: 1 });
  return items;
}

export default async function TagPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { page: pageParam } = await searchParams;
  const page = parsePageParam(pageParam);
  const repo = await getRepository();
  const tag = await repo.getTagBySlug(slug);
  if (!tag) notFound();

  const result = await repo.listPublishedArticles({ tagSlug: slug, page, perPage: PER_PAGE });

  if (page > result.totalPages) notFound();

  return (
    <div className="shell py-8">
      <h1 className="mt-2 font-serif text-[34px] leading-none font-semibold text-navy sm:text-[42px]">{tag.name}</h1>
      <div className="mt-8">
        <SectionHeading title="Reporting on this topic" label={`${result.total} stories`} />
      </div>
      {result.items.length ? (
        <>
          <div className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((article) => (
              <ArticleCard key={article.id} article={article} variant="standard" />
            ))}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} basePath={`/tag/${tag.slug}`} />
        </>
      ) : (
        <div className="mt-6">
          <EmptyState title="No published stories for this topic yet" />
        </div>
      )}
    </div>
  );
}
