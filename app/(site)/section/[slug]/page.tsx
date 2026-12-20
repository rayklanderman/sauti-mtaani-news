import type { Metadata } from "next";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState, Pagination } from "@/components/ui";
import { CivicBand } from "@/components/site/civic-band";
import { getRepository } from "@/lib/data";
import { parsePageParam } from "@/lib/utils";
import { archivePath, publicPageMetadata } from "@/lib/site";

const PER_PAGE = 12;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

const loadSection = cache(async (slug: string, page: number) => {
  if (slug === "latest-news") permanentRedirect(archivePath("/latest", page));
  const repo = await getRepository();
  const category = await repo.getCategoryBySlug(slug);
  if (!category) notFound();
  const result = await repo.listPublishedArticles({ categorySlug: slug, page, perPage: PER_PAGE, order: "newest" });
  if (page > result.totalPages) notFound();
  return { category, result };
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = parsePageParam((await searchParams).page);
  const { category, result } = await loadSection(slug, page);
  const title = category.seoTitle?.trim() || category.name;
  const description = category.seoDescription?.trim() || category.description?.trim() || "Reporting from the " + category.name + " section.";
  return publicPageMetadata(
    archivePath("/section/" + category.slug, page),
    page > 1 ? title + " - page " + page : title,
    description,
    result.total > 0,
  );
}

export default async function SectionPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { category, result } = await loadSection(slug, parsePageParam((await searchParams).page));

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
