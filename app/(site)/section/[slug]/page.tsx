import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState, Pagination } from "@/components/ui";
import { CivicBand } from "@/components/site/civic-band";
import { getRepository } from "@/lib/data";
import { parsePageParam } from "@/lib/utils";

const PER_PAGE = 12;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await (await getRepository()).getCategoryBySlug(slug);
  if (!category) return { title: "Section not found", robots: { index: false } };
  return {
    title: category.seoTitle ?? category.name,
    description: category.seoDescription ?? category.description ?? undefined,
    alternates: { canonical: `/section/${category.slug}` },
  };
}

export default async function SectionPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { page: pageParam } = await searchParams;
  const page = parsePageParam(pageParam);
  if (slug === "latest-news") permanentRedirect(page > 1 ? `/latest?page=${page}` : "/latest");
  const repo = await getRepository();
  const category = await repo.getCategoryBySlug(slug);
  if (!category) notFound();

  const result = await repo.listPublishedArticles({ categorySlug: slug, page, perPage: PER_PAGE });
  const ordered = [...result.items].sort(
    (a, b) => (b.isEditorsPick ? 2 : b.isFeatured ? 1 : 0) - (a.isEditorsPick ? 2 : a.isFeatured ? 1 : 0),
  );

  return (
    <div className="pb-4">
      <div className="border-b border-rule bg-cream">
        <div className="shell py-8 sm:py-10">
          <p className="kicker">Section</p>
          <h1 className="mt-2 font-serif text-[34px] leading-none font-semibold text-navy sm:text-[44px]">
            {category.name}
          </h1>
          {category.description && (
            <p className="mt-3 max-w-2xl text-[14px] leading-6 text-ink-muted">{category.description}</p>
          )}
        </div>
      </div>

      <div className="shell py-8">
        <SectionHeading title={`All ${category.name}`} label={`${result.total} published`} />
        {result.items.length ? (
          <>
            <div className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {ordered.map((article) => (
                <ArticleCard key={article.id} article={article} variant="standard" />
              ))}
            </div>
            <Pagination
              page={result.page}
              totalPages={result.totalPages}
              basePath={`/section/${category.slug}`}
            />
          </>
        ) : (
          <div className="mt-6">
            <EmptyState
              title="Nothing published in this section yet"
              description="Stories assigned to this section will appear here once they are approved and published."
            />
          </div>
        )}
      </div>

      {category.slug === "nairobi" && <CivicBand compact />}
    </div>
  );
}
