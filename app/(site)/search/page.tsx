import type { Metadata } from "next";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState, Pagination } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { parsePageParam } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Search",
  description: "Search published reporting from Sauti Mtaani News.",
  robots: { index: false, follow: true },
  alternates: { canonical: "/search" },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 120);
  const page = parsePageParam(params.page);

  const result = query
    ? await (await getRepository()).listPublishedArticles({ q: query, page, perPage: 10 })
    : null;

  return (
    <div className="shell py-8">
      <p className="kicker">Search the archive</p>
      <h1 className="mt-2 font-serif text-[34px] leading-none font-semibold text-navy sm:text-[44px]">
        Find a story
      </h1>

      <form action="/search" method="get" className="mt-6 flex max-w-2xl gap-2">
        <label htmlFor="q" className="sr-only">
          Search terms
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Names, places, programmes, documents"
          className="input h-11 flex-1"
        />
        <button type="submit" className="btn btn-primary h-11">
          Search
        </button>
      </form>

      {query && result && (
        <div className="mt-10">
          <SectionHeading
            title={query ? `Results for “${query}”` : "Results"}
            label={`${result.total} ${result.total === 1 ? "story" : "stories"}`}
          />
          {result.items.length ? (
            <>
              <div className="mt-5 divide-y divide-rule border-y border-rule">
                {result.items.map((article) => (
                  <article key={article.id} className="grid gap-4 py-5 sm:grid-cols-[220px_1fr]">
                    <ArticleCard article={article} variant="horizontal" />
                    <div className="hidden" aria-hidden="true" />
                  </article>
                ))}
              </div>
              <Pagination page={result.page} totalPages={result.totalPages} basePath="/search" query={{ q: query }} />
            </>
          ) : (
            <div className="mt-5">
              <EmptyState
                title="No matching published stories"
                description="Try a broader term, or browse the sections on the homepage."
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
