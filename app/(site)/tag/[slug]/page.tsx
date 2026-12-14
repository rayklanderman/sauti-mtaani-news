import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { EmptyState } from "@/components/ui";
import { getRepository } from "@/lib/data";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const tag = await (await getRepository()).getTagBySlug(slug);
  if (!tag) return { title: "Topic not found", robots: { index: false } };
  return {
    title: `${tag.name} — reporting`,
    description: `Reporting on ${tag.name} from Sauti Mtaani News.`,
    alternates: { canonical: `/tag/${tag.slug}` },
  };
}

export default async function TagPage({ params }: Props) {
  const { slug } = await params;
  const repo = await getRepository();
  const tag = await repo.getTagBySlug(slug);
  if (!tag) notFound();

  const result = await repo.listPublishedArticles({ tagSlug: slug, perPage: 24 });

  return (
    <div className="shell py-8">
      <p className="kicker">Topic</p>
      <h1 className="mt-2 font-serif text-[34px] leading-none font-semibold text-navy sm:text-[42px]">{tag.name}</h1>
      <div className="mt-8">
        <SectionHeading title="Reporting on this topic" label={`${result.total} stories`} />
      </div>
      {result.items.length ? (
        <div className="mt-6 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((article) => (
            <ArticleCard key={article.id} article={article} variant="standard" />
          ))}
        </div>
      ) : (
        <div className="mt-6">
          <EmptyState title="No published stories for this topic yet" />
        </div>
      )}
    </div>
  );
}
