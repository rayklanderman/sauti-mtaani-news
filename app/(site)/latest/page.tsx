import type { Metadata } from "next";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState, Pagination } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { parsePageParam } from "@/lib/utils";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Latest news",
  description: "The most recent reporting from Sauti Mtaani News.",
  alternates: { canonical: "/latest" },
};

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

  return (
    <div className="shell py-8">
      <SectionHeading title="Latest news" description="Every published report, newest first." label="The feed" />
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
