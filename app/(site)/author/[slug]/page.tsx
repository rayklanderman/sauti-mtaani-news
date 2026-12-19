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
  const author = await (await getRepository()).getAuthorBySlug(slug);
  if (!author) return { title: "Author not found", robots: { index: false } };

  const hasArticles = (await authorArticleCount(slug)).length > 0;
  const indexable = hasArticles && page <= 1;
  return {
    title: page > 1 ? `${author.name} — page ${page}` : author.name,
    description: author.bio ?? `Reporting by ${author.name}.`,
    alternates: { canonical: canonicalUrl(page > 1 ? `/author/${author.slug}?page=${page}` : `/author/${author.slug}`) },
    openGraph: {
      url: absoluteUrl(page > 1 ? `/author/${author.slug}?page=${page}` : `/author/${author.slug}`),
    },
    ...(!indexable ? { robots: { index: false, follow: false } } : {}),
  };
}

async function authorArticleCount(authorSlug: string) {
  const repo = await getRepository();
  const { items } = await repo.listPublishedArticles({ authorSlug, perPage: 1, page: 1 });
  return items;
}

export default async function AuthorPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { page: pageParam } = await searchParams;
  const page = parsePageParam(pageParam);
  const repo = await getRepository();
  const author = await repo.getAuthorBySlug(slug);
  if (!author) notFound();

  const result = await repo.listPublishedArticles({ authorSlug: slug, page, perPage: PER_PAGE });

  if (page > result.totalPages) notFound();

  return (
    <div className="pb-6">
      <div className="border-b border-rule bg-cream">
        <div className="shell py-10">
          <p className="kicker">The newsroom</p>
          <h1 className="mt-2 font-serif text-[32px] leading-none font-semibold text-navy sm:text-[42px]">
            {author.name}
          </h1>
          {author.title && <p className="mt-2 text-[13px] font-medium uppercase tracking-[0.1em] text-ink-muted">{author.title}</p>}
          {author.bio && <p className="mt-4 max-w-2xl text-[14px] leading-6 text-ink-muted">{author.bio}</p>}
        </div>
      </div>

      <div className="shell py-8">
        <SectionHeading title="Published reporting" label={`${result.total} stories`} />
        {result.items.length ? (
          <>
            <div className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {result.items.map((article) => (
                <ArticleCard key={article.id} article={article} variant="standard" />
              ))}
            </div>
            <Pagination page={result.page} totalPages={result.totalPages} basePath={`/author/${author.slug}`} />
          </>
        ) : (
          <div className="mt-6">
            <EmptyState title="No published stories by this author yet" />
          </div>
        )}
      </div>
    </div>
  );
}
