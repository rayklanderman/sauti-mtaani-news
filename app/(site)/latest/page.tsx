import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { ArticleCard } from "@/components/editorial/article-card";
import { EmptyState, Pagination } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { archivePath, publicPageMetadata } from "@/lib/site";
import { parsePageParam } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PER_PAGE = 12;
type Props = { searchParams: Promise<{ page?: string | string[] }> };

const loadLatest = cache(async (page: number) => {
  const repo = await getRepository();
  const result = await repo.listPublishedArticles({ page, perPage: PER_PAGE, order: "newest" });
  if (page > result.totalPages) notFound();
  return result;
});

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page);
  const result = await loadLatest(page);
  return publicPageMetadata(
    archivePath("/latest", page),
    page > 1 ? "Latest news - page " + page : "Latest news",
    "The most recent reporting from Sauti Mtaani News.",
    result.total > 0,
  );
}

export default async function LatestPage({ searchParams }: Props) {
  const result = await loadLatest(parsePageParam((await searchParams).page));

  return (
    <div className="shell py-8">
      <h1 className="mt-2 font-serif text-[34px] leading-none font-semibold text-navy sm:text-[44px]">Latest news</h1>
      <p className="mt-3 max-w-2xl text-[14px] leading-6 text-ink-muted">
        Every published report, newest first.
      </p>
      {result.items.length ? (
        <>
          <div className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((article) => (
              <ArticleCard key={article.id} article={article} variant="standard" />
            ))}
          </div>
          <Pagination page={result.page} totalPages={result.totalPages} basePath="/latest" />
        </>
      ) : (
        <div className="mt-6">
          <EmptyState
            title="No published stories yet"
            description="The first edition is still with the editorial desk. Subscribe to receive it when it goes live."
          />
        </div>
      )}
    </div>
  );
}
