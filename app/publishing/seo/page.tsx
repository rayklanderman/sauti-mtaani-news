import Link from "next/link";

import { getRepository } from "@/lib/data";
import { validateArticleSeo } from "@/lib/ai/editorial";
import { absoluteUrl } from "@/lib/site";

export default async function StudioSeoPage() {
  const repo = await getRepository();
  const { items } = await repo.listPublishedArticles({ perPage: 50 });
  const titleCounts = new Map<string, number>();
  for (const article of items) {
    const title = (article.seo.title ?? article.headline).toLowerCase();
    titleCounts.set(title, (titleCounts.get(title) ?? 0) + 1);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-[26px] font-semibold text-navy">SEO</h1>
        <p className="mt-1 max-w-2xl text-[13px] leading-5 text-ink-muted">
          Live checks against published articles: metadata, canonical URLs, image text, indexability and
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
          {items.map((article) => {
            const findings = validateArticleSeo(article);
            const title = article.seo.title ?? article.headline;
            if ((titleCounts.get(title.toLowerCase()) ?? 0) > 1) {
              findings.push({ level: "warning", message: "Another published article uses the same SEO title." });
            }
            if (article.seo.canonicalUrl && !article.seo.canonicalUrl.startsWith("https://")) {
              findings.push({ level: "blocking", message: "Canonical URL is not an absolute HTTPS URL." });
            }
            return (
              <li key={article.id} className="px-4 py-3">
                <Link href={`/publishing/articles/${article.id}`} className="font-serif text-[15px] text-navy hover:text-orange-ink">
                  {article.headline}
                </Link>
                <span className="block text-[11px] text-ink-faint">{absoluteUrl(`/news/${article.slug}`)}</span>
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
