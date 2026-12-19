import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArticleCard } from "@/components/editorial/article-card";
import { EmptyState, Pagination } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { canonicalUrl, absoluteUrl } from "@/lib/site";
import { parsePageParam } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ page?: string }> }): Promise<Metadata> {
  const params = await searchParams;
  const page = parsePageParam(params.page);
  const title = page > 1 ? `Latest news — page ${page}` : "Latest news";
  return {
    title,
    description: "The most recent reporting from Sauti Mtaani News.",
    alternates: { canonical: canonicalUrl(page > 1 ? `/latest?page=${page}` : "/latest") },
    openGraph: {
      url: absoluteUrl(page > 1 ? `/latest?page=${page}` : "/latest"),
    },
  };
}

const PER_PAGE = 12;

export default async function LatestPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const params = await searchParams;
  const page = parsePageParam(params.page);
  const repo = await getRepository();
  const result = await repo.listPublishedArticles({ page, perPage: PER_PAGE, order: "newest" });

  // A valid page number beyond the result set is a genuine 404, never an
  // empty 200 that duplicates page 1's metadata.
  if (page > result.totalPages) notFound();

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
