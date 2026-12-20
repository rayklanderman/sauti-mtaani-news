import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState, Pagination } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { parsePageParam } from "@/lib/utils";
import { archivePath, publicPageMetadata } from "@/lib/site";

const PER_PAGE = 24;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

const loadTag = cache(async (slug: string, page: number) => {
  const repo = await getRepository();
  const tag = await repo.getTagBySlug(slug);
  if (!tag) notFound();
  const result = await repo.listPublishedArticles({ tagSlug: slug, page, perPage: PER_PAGE, order: "newest" });
  if (page > result.totalPages) notFound();
  return { tag, result };
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = parsePageParam((await searchParams).page);
  const { tag, result } = await loadTag(slug, page);
  const title = tag.name + " reporting";
  const description = "Reporting on " + tag.name + " from Sauti Mtaani News.";
  return publicPageMetadata(
    archivePath("/tag/" + tag.slug, page),
    page > 1 ? title + " - page " + page : title,
    description,
    result.total > 0,
  );
}

export default async function TagPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { tag, result } = await loadTag(slug, parsePageParam((await searchParams).page));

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
