import Link from "next/link";

import { mediaSrcSet, mediaUrl } from "@/lib/content/media-url";
import type { ArticleView } from "@/lib/types";
import { cn, formatDate, relativeTime } from "@/lib/utils";

import { NewsImage } from "./news-image";

function Meta({ article, className }: { article: ArticleView; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-faint", className)}>
      <time dateTime={article.publishedAt ?? undefined}>{formatDate(article.publishedAt, { day: "numeric", month: "short", year: "numeric" })}</time>
      <span aria-hidden="true">·</span>
      <span>{article.readingMinutes} min read</span>
    </p>
  );
}

function Kicker({ article }: { article: ArticleView }) {
  return (
    <Link
      href={`/section/${article.category.slug}`}
      className="kicker inline-block hover:text-orange"
    >
      {article.category.name}
    </Link>
  );
}

export function ArticleCard({
  article,
  variant = "standard",
  priority = false,
  showStandfirst = false,
}: {
  article: ArticleView;
  variant?: "lead" | "standard" | "compact" | "horizontal" | "feature";
  priority?: boolean;
  showStandfirst?: boolean;
}) {
  const href = `/news/${article.slug}`;
  const image = mediaUrl(article.featuredMedia, "hero");
  const srcSet = mediaSrcSet(article.featuredMedia);

  if (variant === "lead") {
    return (
      <article className="group">
        <Link href={href} className="block overflow-hidden bg-cream-dark" tabIndex={-1} aria-hidden="true">
          <NewsImage
            src={image}
            srcSet={srcSet}
            sizes="(min-width: 1024px) 760px, 100vw"
            alt={article.featuredMedia?.altText ?? article.headline}
            width={article.featuredMedia?.width}
            height={article.featuredMedia?.height}
            priority={priority}
            className="aspect-[3/2] transition-transform duration-300 group-hover:scale-[1.01]"
          />
        </Link>
        <div className="pt-4">
          <Kicker article={article} />
          <h2 className="mt-2 font-serif text-[30px] leading-[1.12] font-semibold text-navy sm:text-[40px]">
            <Link href={href} className="headline-link">
              {article.headline}
            </Link>
          </h2>
          {(showStandfirst || article.standfirst) && article.standfirst && (
            <p className="mt-3 max-w-2xl text-[15px] leading-6 text-ink-muted">{article.standfirst}</p>
          )}
          <Meta article={article} className="mt-3" />
        </div>
      </article>
    );
  }

  if (variant === "feature") {
    return (
      <article className="group grid gap-5 border-t border-rule pt-5 sm:grid-cols-5">
        <Link href={href} className="block self-start overflow-hidden bg-cream-dark sm:col-span-2" tabIndex={-1} aria-hidden="true">
          <NewsImage
            src={image}
            srcSet={srcSet}
            sizes="(min-width: 1024px) 240px, 40vw"
            alt={article.featuredMedia?.altText ?? article.headline}
            width={article.featuredMedia?.width}
            height={article.featuredMedia?.height}
            className="aspect-[4/3] transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </Link>
        <div className="sm:col-span-3">
          <Kicker article={article} />
          <h3 className="mt-1.5 font-serif text-[21px] leading-[1.2] font-semibold text-navy">
            <Link href={href} className="headline-link">
              {article.headline}
            </Link>
          </h3>
          <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-ink-muted">{article.standfirst}</p>
          <Meta article={article} className="mt-2" />
        </div>
      </article>
    );
  }

  if (variant === "horizontal") {
    return (
      <article className="group flex gap-3">
        <div className="min-w-0 flex-1">
          <Kicker article={article} />
          <h3 className="mt-1 font-serif text-[17px] leading-[1.25] font-semibold text-navy">
            <Link href={href} className="headline-link">
              {article.headline}
            </Link>
          </h3>
          <p className="mt-1.5 text-[11px] text-ink-faint">{relativeTime(article.publishedAt)}</p>
        </div>
        <Link href={href} className="w-24 shrink-0 self-start overflow-hidden bg-cream-dark" tabIndex={-1} aria-hidden="true">
          <NewsImage
            src={image}
            srcSet={srcSet}
            sizes="96px"
            alt={article.featuredMedia?.altText ?? article.headline}
            width={article.featuredMedia?.width}
            height={article.featuredMedia?.height}
            className="aspect-square"
          />
        </Link>
      </article>
    );
  }

  if (variant === "compact") {
    return (
      <article className="group">
        <Kicker article={article} />
        <h3 className="mt-1 font-serif text-[18px] leading-[1.28] font-semibold text-navy">
          <Link href={href} className="headline-link">
            {article.headline}
          </Link>
        </h3>
        <Meta article={article} className="mt-1.5" />
      </article>
    );
  }

  return (
    <article className="group">
      <Link href={href} className="block overflow-hidden bg-cream-dark" tabIndex={-1} aria-hidden="true">
        <NewsImage
          src={image}
          srcSet={srcSet}
          sizes="(min-width: 1024px) 380px, 100vw"
          alt={article.featuredMedia?.altText ?? article.headline}
          width={article.featuredMedia?.width}
          height={article.featuredMedia?.height}
          priority={priority}
          className="aspect-[3/2] transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </Link>
      <div className="pt-3">
        <Kicker article={article} />
        <h3 className="mt-1.5 font-serif text-[22px] leading-[1.18] font-semibold text-navy">
          <Link href={href} className="headline-link">
            {article.headline}
          </Link>
        </h3>
        {article.standfirst && <p className="mt-2 line-clamp-2 text-[13px] leading-5 text-ink-muted">{article.standfirst}</p>}
        <Meta article={article} className="mt-2" />
      </div>
    </article>
  );
}
