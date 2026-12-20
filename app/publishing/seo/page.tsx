import Link from "next/link";

import { articleTextMetadata, resolveArticleCanonical } from "@/lib/article-seo";
import { getRepository } from "@/lib/data";
import { validateArticleSeo } from "@/lib/ai/editorial";
import { absoluteUrl } from "@/lib/site";

export default async function StudioSeoPage() {
  const repo = await getRepository();
  const { items } = await repo.listPublishedArticles({ perPage: 50 });
  const titleCounts = new Map<string, number>();
  for (const article of items) {
    const title = articleTextMetadata(article).title.toLowerCase();
    titleCounts.set(title, (titleCounts.get(title) ?? 0) + 1);
  }

  const reviewed = await Promise.all(items.map(async (article) => ({
    article,
    canonical: await resolveArticleCanonical(article, (slug) => repo.getPublishedArticleBySlug(slug)),
  })));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-[26px] font-semibold text-navy">SEO</h1>
        <p className="mt-1 max-w-2xl text-[13px] leading-5 text-ink-muted">
          Checks on the latest 50 published articles, including duplicate titles, canonical URLs, image text, indexability and
          social-image readiness. Fixes are applied through the normal article editor so revisions stay auditable.
        </p>
        <p className="mt-2 text-[12px]">
          <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="font-semibold text-orange-ink underline underline-offset-2">
            Open Google Search Console
          </a>
          <span className="text-ink-faint"> · sitemaps: </span>
          <a href={absoluteUrl("/sitemap.xml")} className="text-orange-ink underline underline-offset-2">sitemap.xml</a>
          <span className="text-ink-faint"> · </span>
          <a href={absoluteUrl("/news-sitemap.xml")} className="text-orange-ink underline underline-offset-2">news-sitemap.xml</a>
          <span className="text-ink-faint"> · </span>
          <a href={absoluteUrl("/rss.xml")} className="text-orange-ink underline underline-offset-2">RSS</a>
        </p>
      </div>

      <section className="border border-rule bg-white">
        <ul className="divide-y divide-rule">
          {reviewed.map(({ article, canonical }) => {
            const findings = validateArticleSeo(article);
            const { title } = articleTextMetadata(article);
            if ((titleCounts.get(title.toLowerCase()) ?? 0) > 1) {
              findings.push({ level: "warning", message: "Another published article uses the same SEO title." });
            }
            if (["invalid", "unavailable", "chain"].includes(canonical.reason)) {
              findings.push({ level: "warning", message: "This canonical override is unsupported. The public page uses its own URL." });
            }
            if (canonical.reason === "consolidated") {
              findings.push({ level: "warning", message: "This story consolidates into another article and is omitted from discovery feeds." });
            }
            if (!article.author) findings.push({ level: "warning", message: "The newsroom is credited because no author profile is assigned." });
            if (article.editorialModifiedAt && article.publishedAt && Date.parse(article.editorialModifiedAt) < Date.parse(article.publishedAt)) {
              findings.push({ level: "blocking", message: "The editorial modification predates first publication." });
            }
            return (
              <li key={article.id} className="px-4 py-3">
                <Link href={`/publishing/articles/${article.id}`} className="font-serif text-[15px] text-navy hover:text-orange-ink">
                  {article.headline}
                </Link>
                <span className="block text-[11px] text-ink-faint">{canonical.url}</span>
                {findings.length ? (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[12px]">
                    {findings.map((finding, i) => (
                      <li key={i} className={finding.level === "blocking" ? "text-red-800" : "text-ink-muted"}>{finding.message}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[12px] text-emerald-800">No findings.</p>
                )}
              </li>
            );
          })}
          {!items.length && <li className="px-4 py-8 text-[13px] text-ink-muted">No published articles yet.</li>}
        </ul>
      </section>
    </div>
  );
}
