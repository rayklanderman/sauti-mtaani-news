import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { cache } from "react";
import { AlertTriangle, Clock, UserRound } from "lucide-react";

import { ArticleCard } from "@/components/editorial/article-card";
import { ArticleContent } from "@/components/editorial/article-content";
import { NewsImage } from "@/components/editorial/news-image";
import ShareBar from "@/components/editorial/share-bar";
import ViewTracker from "@/components/editorial/view-tracker";
import { NewsletterSection } from "@/components/site/newsletter-section";
import { SectionHeading } from "@/components/editorial/section-heading";
import { getRepository } from "@/lib/data";
import { mediaSrcSet, mediaUrl } from "@/lib/content/media-url";
import { articleTextMetadata, editorialImages, previewImage, resolveArticleCanonical } from "@/lib/article-seo";
import { absoluteUrl, publisherSchema, rssAlternate, SITE } from "@/lib/site";
import { formatDate, formatDateTime } from "@/lib/utils";

export const revalidate = 0;

const RONO_FEATURE = "esther-passaris-builds-home-elias-kibet-rono-family-kericho";
const RONO_EARLIER_COVERAGE = [
  "passaris-issues-final-ultimatum-to-governor-sakaja-over-boys-death-in-nairobi-sewer",
  "passaris-nairobi-county-compensation-elias-kibet-rono",
];

type PageProps = { params: Promise<{ slug: string }> };

const loadArticle = cache(async (slug: string) => {
  const repo = await getRepository();
  const article = await repo.getPublishedArticleBySlug(slug);
  if (!article) notFound();
  const canonical = await resolveArticleCanonical(article, (target) => repo.getPublishedArticleBySlug(target));
  return { article, canonical: canonical.url };
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { article, canonical } = await loadArticle((await params).slug);
  const { title, description } = articleTextMetadata(article);
  const image = previewImage(article);
  const socialTitle = article.slug === RONO_FEATURE
    ? "Bloggers Got It Wrong! How Esther Passaris Built Baby Elias's Family a Three-Bedroom Home"
    : title;

  return {
    title,
    description,
    alternates: article.seo.noindex ? rssAlternate : { ...rssAlternate, canonical },
    authors: article.author ? [{ name: article.author.name }] : undefined,
    robots: article.seo.noindex ? { index: false, follow: true } : { "max-image-preview": "large" },
    openGraph: {
      type: "article",
      title: socialTitle,
      description,
      url: canonical,
      siteName: SITE.name,
      locale: SITE.locale,
      publishedTime: article.publishedAt ?? undefined,
      modifiedTime: article.editorialModifiedAt ?? undefined,
      section: article.category.name,
      tags: article.tags.map((tag) => tag.name),
      images: [{ url: image.url, width: image.width, height: image.height, alt: image.alt, type: image.mimeType }],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [{ url: image.url, alt: image.alt, width: image.width, height: image.height }],
    },
  };
}

export default async function ArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const repo = await getRepository();
  const { article, canonical } = await loadArticle(slug);

  const ronoFeature = article.slug === RONO_FEATURE;
  const [relatedAll, latest, settings, nonce] = await Promise.all([
    ronoFeature
      ? Promise.all(RONO_EARLIER_COVERAGE.map((earlierSlug) => repo.getPublishedArticleBySlug(earlierSlug)))
        .then((items) => items.filter((item) => item !== null))
      : repo.listRelatedArticles(article, 6),
    ronoFeature
      ? Promise.resolve({ items: [] })
      : repo.listPublishedArticles({ categorySlug: article.category.slug, perPage: 5, excludeId: article.id }),
    repo.getSettings(),
    headers().then((list) => list.get("x-nonce")),
  ]);

  // Related reporting must not repeat the sidebar's "More from…" stories.
  const sidebarArticles = ronoFeature ? relatedAll : latest.items;
  const sidebarIds = new Set(sidebarArticles.map((item) => item.id));
  const related = ronoFeature ? [] : relatedAll.filter((item) => !sidebarIds.has(item.id)).slice(0, 3);

  const photos = editorialImages(article);
  const image = mediaSrcSet(article.featuredMedia);
  const hero = mediaUrl(article.featuredMedia, "hero");
  const showCorrection = Boolean(article.correctionNote);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.headline,
    description: articleTextMetadata(article).description,
    image: photos.length ? photos : undefined,
    datePublished: article.publishedAt,
    dateModified: article.editorialModifiedAt ?? undefined,
    mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
    articleSection: [article.category.name, ...(article.secondaryCategories ?? []).map(({ name }) => name)],
    keywords: article.tags.map((tag) => tag.name).join(", "),
    inLanguage: "en-KE",
    isAccessibleForFree: true,
    author: article.author
      ? { "@type": article.author.slug === "editorial-desk" ? "Organization" : "Person", name: article.author.name, url: absoluteUrl("/author/" + article.author.slug) }
      : { "@id": publisherSchema()["@id"] },
    publisher: publisherSchema(),
    ...(showCorrection
      ? {
          correction: {
            "@type": "CorrectionComment",
            text: article.correctionNote,
            dateCreated: article.correctedAt ?? undefined,
          },
        }
      : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce ?? undefined}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        nonce={nonce ?? undefined}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
              { "@type": "ListItem", position: 2, name: article.category.name, item: absoluteUrl(`/section/${article.category.slug}`) },
              { "@type": "ListItem", position: 3, name: article.headline, item: canonical },
            ],
          }).replace(/</g, "\\u003c"),
        }}
      />
      <ViewTracker articleId={article.id} slug={article.slug} />

      <article className="pb-10">
        <div className="shell">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 py-4 text-[11px] text-ink-faint">
            <Link href="/" className="hover:text-navy">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href={`/section/${article.category.slug}`} className="hover:text-navy">
              {article.category.name}
            </Link>
          </nav>

          <div className="grid gap-10 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-8">
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {(ronoFeature ? [article.category] : [article.category, ...(article.secondaryCategories ?? [])]).map((section) => (
                  <Link key={section.id} href={"/section/" + section.slug} className="kicker hover:underline">{section.name}</Link>
                ))}
              </div>
              <h1 className="mt-2 font-serif text-[34px] leading-[1.06] font-semibold text-navy sm:text-[46px] lg:text-[54px]">
                {article.headline}
              </h1>
              {article.standfirst && (
                <p className="mt-4 max-w-3xl font-serif text-[19px] leading-[1.5] text-ink-muted sm:text-[22px]">
                  {article.standfirst}
                </p>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-4 text-[12px] text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <UserRound className="size-3.5" aria-hidden="true" />
                  {article.author ? (
                    <Link href={`/author/${article.author.slug}`} className="font-semibold text-navy hover:text-orange-ink">
                      {article.author.name}
                    </Link>
                  ) : (
                    <span className="font-semibold text-navy">Sauti Mtaani News desk</span>
                  )}
                </span>
                <time dateTime={article.publishedAt ?? undefined} className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5" aria-hidden="true" />
                  {formatDate(article.publishedAt, { day: "numeric", month: "long", year: "numeric" })}
                </time>
                <span aria-hidden="true">·</span>
                <span>{article.readingMinutes} min read</span>
                {article.editorialModifiedAt && (
                  <span className="text-ink-faint">Updated {formatDate(article.editorialModifiedAt, { day: "numeric", month: "long" })}</span>
                )}
              </div>

              <div className="mt-3">
                <ShareBar url={canonical} title={article.headline} />
              </div>

              {article.editorialDisclosure && (
                <div className="mt-5 border-l-4 border-orange bg-cream px-4 py-3 text-[12.5px] leading-5 text-ink-muted">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-orange-ink">
                    {/^sources?\s*:/i.test(article.editorialDisclosure.trim()) ? "Sources" : "Publication affiliation"}
                  </p>
                  {article.editorialDisclosure.trim().replace(/^sources?\s*:\s*/i, "")}
                </div>
              )}

              {showCorrection && (
                <div className="mt-5 border border-rule bg-white px-4 py-3 text-[12.5px] leading-5 text-ink-muted">
                  <p className="mb-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-navy">
                    <AlertTriangle className="size-3.5" aria-hidden="true" /> Correction
                  </p>
                  {article.correctionNote}
                  {article.correctedAt && (
                    <span className="mt-1 block text-[11px] text-ink-faint">
                      Corrected {formatDateTime(article.correctedAt)}
                    </span>
                  )}
                </div>
              )}

              {hero && (
                <figure className="mt-7">
                  <div className="overflow-hidden bg-cream-dark">
                    <NewsImage
                      src={hero}
                      srcSet={image}
                      sizes="(min-width: 1024px) 800px, 100vw"
                      alt={article.featuredMedia?.altText ?? article.headline}
                      width={article.featuredMedia?.width}
                      height={article.featuredMedia?.height}
                      priority
                      className="aspect-[3/2]"
                    />
                  </div>
                  {(article.featuredMedia?.caption || article.featuredMedia?.credit) && (
                    <figcaption className="mt-2 border-l-2 border-orange pl-3 text-[12.5px] leading-5 text-ink-muted">
                      {article.featuredMedia?.caption}
                      {article.featuredMedia?.credit && (
                        <span className="mt-1 block text-[11.5px] text-ink-faint">
                          Photo:{" "}
                          {article.featuredMedia.creditUrl ? (
                            <a
                              href={article.featuredMedia.creditUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline underline-offset-2 hover:text-orange-ink"
                            >
                              {article.featuredMedia.credit}
                            </a>
                          ) : (
                            article.featuredMedia.credit
                          )}
                        </span>
                      )}
                    </figcaption>
                  )}
                </figure>
              )}

              <div className="mx-auto mt-8 max-w-[720px]">
                <ArticleContent doc={article.contentJson} featuredMediaId={article.featuredMediaId} />

                {article.tags.length > 0 && (
                  <div className="mt-10 border-t border-rule pt-5">
                    <p className="kicker-muted">Topics</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {article.tags.map((tag) => (
                        <li key={tag.id}>
                          <Link
                            href={`/tag/${tag.slug}`}
                            className="inline-flex border border-rule px-2.5 py-1 text-[11px] font-semibold text-navy hover:border-navy hover:bg-cream"
                          >
                            {tag.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {article.author && (
                  <div className="mt-8 border border-rule bg-cream/50 p-5">
                    <p className="kicker-muted">About the author</p>
                    <p className="mt-1 font-serif text-lg text-navy">
                      <Link href={`/author/${article.author.slug}`} className="hover:text-orange-ink">
                        {article.author.name}
                      </Link>
                    </p>
                    {article.author.title && <p className="text-[12px] text-ink-muted">{article.author.title}</p>}
                    {article.author.bio && (
                      <p className="mt-2 text-[13px] leading-6 text-ink-muted">{article.author.bio}</p>
                    )}
                  </div>
                )}

                <div className="mt-6 text-[12px] leading-6 text-ink-faint">
                  <p>
                    Sources and documents referenced in this report are linked in the text. Corrections are
                    handled by the editorial desk
                    {SITE.editorialEmail.length > 0 ? (
                      <>
                        {" "}— email{" "}
                        <a href={`mailto:${SITE.editorialEmail}`} className="text-navy underline decoration-orange underline-offset-2">
                          {SITE.editorialEmail}
                        </a>
                      </>
                    ) : null}
                    . Source attribution and any publication affiliation or funding relationship are disclosed above where they exist.
                  </p>
                </div>
              </div>
            </div>

            <aside className="space-y-8 lg:col-span-4 lg:self-start lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pb-2 lg:pr-2">
              {(!ronoFeature || sidebarArticles.length > 0) && (
                <div>
                  <SectionHeading title={ronoFeature ? "Earlier coverage" : "More from " + article.category.name}
                    href={ronoFeature ? undefined : "/section/" + article.category.slug} />
                  <div className="mt-4 space-y-4">
                    {sidebarArticles.length ? sidebarArticles.slice(0, 4).map((item) => (
                      <ArticleCard key={item.id} article={item} variant="horizontal" />
                    )) : (
                      <p className="text-[13px] leading-6 text-ink-muted">No other stories in this section yet.</p>
                    )}
                  </div>
                </div>
              )}

              {!ronoFeature && (
                <div className="border border-rule bg-cream p-4">
                  <p className="kicker">The civic record</p>
                  <p className="mt-2 text-[13px] leading-6 text-ink-muted">
                    Poll figures referenced by the newsroom are dated snapshots from the Sauti Mtaani civic
                    platform, not live results. Read the methodology before citing a ranking.
                  </p>
                  <a
                    href={settings.pollUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary mt-3 w-full justify-between"
                  >
                    Open the poll
                    <span aria-hidden="true">↗</span>
                  </a>
                  <a
                    href={settings.pollMethodologyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 block text-[11px] font-semibold text-navy underline decoration-orange underline-offset-4"
                  >
                    How the rankings work
                  </a>
                </div>
              )}
            </aside>
          </div>
        </div>

        {related.length > 0 && (
          <div className="shell mt-12">
            <SectionHeading title="Related reporting" label="Continue reading" />
            <div className="mt-5 grid gap-8 sm:grid-cols-3">
              {related.map((item) => (
                <ArticleCard key={item.id} article={item} variant="feature" />
              ))}
            </div>
          </div>
        )}
      </article>

      <NewsletterSection />
    </>
  );
}
