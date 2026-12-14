import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState } from "@/components/ui";
import { getRepository } from "@/lib/data";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const author = await (await getRepository()).getAuthorBySlug(slug);
  if (!author) return { title: "Author not found", robots: { index: false } };
  return {
    title: author.name,
    description: author.bio ?? `Reporting by ${author.name}.`,
    alternates: { canonical: `/author/${author.slug}` },
  };
}

export default async function AuthorPage({ params }: Props) {
  const { slug } = await params;
  const repo = await getRepository();
  const author = await repo.getAuthorBySlug(slug);
  if (!author) notFound();

  const result = await repo.listPublishedArticles({ authorSlug: slug, perPage: 24 });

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
          <div className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((article) => (
              <ArticleCard key={article.id} article={article} variant="standard" />
            ))}
          </div>
        ) : (
          <div className="mt-6">
            <EmptyState title="No published stories by this author yet" />
          </div>
        )}
      </div>
    </div>
  );
}
