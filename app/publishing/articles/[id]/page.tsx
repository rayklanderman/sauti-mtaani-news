import Link from "next/link";
import { notFound } from "next/navigation";

import { ArticleContent } from "@/components/editorial/article-content";
import { NewsImage } from "@/components/editorial/news-image";
import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { approvalHash, validateArticleSeo } from "@/lib/ai/editorial";
import { findSessionByArticle } from "@/lib/ai/store";
import { mediaUrl } from "@/lib/content/media-url";
import { validateForPublication } from "@/lib/publishing";
import { absoluteUrl, SITE } from "@/lib/site";
import { STATUS_LABELS } from "@/lib/types";
import { approveRevisionAction, publishApprovedAction, submitForReviewAction } from "../../actions";

export default async function StudioArticleReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; approved?: string; published?: string; url?: string; verified?: string; review?: string; prepared?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const actor = await requireActor();
  const repo = await getRepository();
  const article = await repo.getArticleById(id);
  if (!article) notFound();

  const [tags, categories, authors, featured, og, session, validation] = await Promise.all([
    repo.listArticleTagIds(id),
    repo.listCategories(true),
    repo.listAllAuthors(),
    article.featuredMediaId ? repo.getMedia(article.featuredMediaId) : Promise.resolve(null),
    article.seo.ogMediaId ? repo.getMedia(article.seo.ogMediaId) : Promise.resolve(null),
    findSessionByArticle(id).catch(() => null),
    validateForPublication(article),
  ]);
  const tagRows = (await repo.listAllTags()).filter((t) => tags.includes(t.id));
  const category = categories.find((c) => c.id === article.categoryId);
  const author = authors.find((a) => a.id === article.authorId);
  const seoFindings = validateArticleSeo({ headline: article.headline, seo: article.seo, featuredMedia: featured, ogMedia: og });
  const currentHash = approvalHash(article, tags);
  const approvedCurrent = Boolean(session?.approvalHash && session.approvalHash === currentHash);
  const changedSinceApproval = Boolean(session?.approvalHash && session.approvalHash !== currentHash);
  const canApprove = ["admin", "editor"].includes(actor.role);
  const seoTitle = article.seo.title ?? article.headline;
  const seoDescription = article.seo.description ?? article.standfirst ?? SITE.description;
  const heroSrc = mediaUrl(featured, "hero");

  return (
    <div className="space-y-5">
      <div>
        <Link href="/publishing/articles" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink">← Articles</Link>
        <h1 className="mt-1 font-serif text-[24px] font-semibold text-navy">Review &amp; publish</h1>
        <p className="mt-1 text-[12px] text-ink-faint">
          {STATUS_LABELS[article.status]} · /news/{article.slug}
          {category ? ` · ${category.name}` : ""}{author ? ` · ${author.name}` : ""}
        </p>
      </div>

      {query.error && <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-900">{query.error}</p>}
      {query.approved && <p role="status" className="border border-emerald-700 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900">This exact revision is approved. You can now publish it.</p>}
      {query.review && <p role="status" className="border border-rule bg-cream px-4 py-3 text-[13px]">Submitted for review.</p>}
      {query.prepared && <p role="status" className="border border-rule bg-cream px-4 py-3 text-[13px]">Prepared {query.prepared} draft(s) from research. Review the sources, photographs and SEO below before approving.</p>}
      {query.published && (
        <p role="status" className="border border-emerald-700 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900">
          Published.{" "}
          {query.url && <a href={query.url} className="font-semibold underline" target="_blank" rel="noopener noreferrer">{query.url}</a>}
          {query.verified === "1" ? " The public URL was verified (HTTP 200 with the headline)." : " Public verification could not be confirmed yet; open the URL to check."}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/admin/articles/${article.id}/edit`} className="btn btn-ghost">Edit in newsroom</Link>
        {article.status === "draft" && (
          <form action={submitForReviewAction}><input type="hidden" name="articleId" value={article.id} /><button className="btn btn-ghost" type="submit">Submit for review</button></form>
        )}
        {article.status === "published" && query.url ? (
          <a href={query.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary">View public article</a>
        ) : article.status === "published" ? (
          <a href={absoluteUrl(`/news/${article.slug}`)} target="_blank" rel="noopener noreferrer" className="btn btn-primary">View public article</a>
        ) : (
          <>
            <form action={approveRevisionAction}>
              <input type="hidden" name="articleId" value={article.id} />
              <button type="submit" disabled={!canApprove} className="btn btn-ghost">Approve this revision</button>
            </form>
            <form action={publishApprovedAction}>
              <input type="hidden" name="articleId" value={article.id} />
              <button
                type="submit"
                disabled={!canApprove || !approvedCurrent}
                className="btn btn-accent"
                title={approvedCurrent ? "Publish the approved revision" : "Approve this revision first"}
              >
                Approve and publish
              </button>
            </form>
          </>
        )}
      </div>
      <p className="text-[12px] text-ink-faint">
        {approvedCurrent
          ? "Approval is bound to this exact revision. Any later edit to the headline, body, images, tags or SEO invalidates it."
          : changedSinceApproval
            ? "This article changed after approval, so the earlier approval no longer applies. Review and approve the current revision."
            : "Publication requires two deliberate steps: approve this exact revision, then publish it."}
        {!canApprove ? " Your role cannot approve publications." : ""}
      </p>

      <div className="grid gap-5 lg:grid-cols-5">
        <article className="border border-rule bg-white p-5 lg:col-span-3">
          <p className="kicker">{category?.name ?? "Article"}</p>
          <h2 className="mt-2 font-serif text-[28px] font-semibold leading-tight text-navy">{article.headline}</h2>
          {article.standfirst && <p className="mt-2 font-serif text-[16px] leading-6 text-ink-muted">{article.standfirst}</p>}
          {heroSrc && featured && (
            <figure className="mt-4">
              <NewsImage src={heroSrc} alt={featured.altText} width={featured.width} height={featured.height} className="aspect-[3/2] w-full" />
              <figcaption className="mt-1.5 text-[11px] text-ink-faint">{featured.caption} {featured.credit ? `Photo: ${featured.credit}` : ""} · rights: {featured.rights}</figcaption>
            </figure>
          )}
          <div className="mt-4">
            <ArticleContent doc={article.contentJson} featuredMediaId={article.featuredMediaId} />
          </div>
          {tagRows.length > 0 && <p className="mt-4 text-[12px] text-ink-faint">Tags: {tagRows.map((t) => t.name).join(", ")}</p>}
        </article>

        <div className="space-y-4 lg:col-span-2">
          <section className="border border-rule bg-white p-4">
            <h3 className="font-serif text-[16px] text-navy">Pre-publication checks</h3>
            {validation.blocking.length === 0 && seoFindings.filter((f) => f.level === "blocking").length === 0 ? (
              <p className="mt-2 text-[13px] text-emerald-800">No blocking problems found.</p>
            ) : (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-red-800">
                {[...validation.blocking, ...seoFindings.filter((f) => f.level === "blocking").map((f) => f.message)].map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            )}
            {(validation.warnings.length > 0 || seoFindings.some((f) => f.level === "warning")) && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-ink-muted">
                {[...validation.warnings, ...seoFindings.filter((f) => f.level === "warning").map((f) => f.message)].map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            )}
            <dl className="mt-3 space-y-1 text-[12px] text-ink-muted">
              <div>SEO title ({seoTitle.length}/70): <span className="text-navy">{seoTitle}</span></div>
              <div>Description ({seoDescription.length}/160): <span className="text-navy">{seoDescription}</span></div>
              <div>Canonical: <span className="text-navy">{article.seo.canonicalUrl ?? absoluteUrl(`/news/${article.slug}`)}</span></div>
            </dl>
          </section>

          {session?.report && (
            <section className="border border-rule bg-white p-4">
              <h3 className="font-serif text-[16px] text-navy">Research evidence</h3>
              <ul className="mt-2 space-y-1.5 text-[12px]">
                {session.report.sources.map((s) => (
                  <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="text-orange-ink underline underline-offset-2">{s.title}</a></li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-ink-faint">From research session · {session.report.provider}</p>
            </section>
          )}

          <section className="border border-rule bg-white p-4">
            <h3 className="font-serif text-[16px] text-navy">Sharing previews <span className="text-[11px] font-normal text-ink-faint">(simulated)</span></h3>
            <div className="mt-3 space-y-3 text-[12px]">
              <div className="border border-rule p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">Google</p>
                <p className="mt-1 text-[15px] text-[#1a0dab]">{seoTitle}</p>
                <p className="text-emerald-800">{absoluteUrl(`/news/${article.slug}`)}</p>
                <p className="text-ink-muted">{seoDescription}</p>
              </div>
              <div className="border border-rule bg-[#075e54] p-3 text-white">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">WhatsApp</p>
                <p className="mt-1 font-semibold">{seoTitle}</p>
                <p className="text-white/80">{seoDescription}</p>
                <p className="text-white/60">news.sautimtaani.site</p>
              </div>
              <div className="border border-rule p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-faint">X / Facebook / LinkedIn</p>
                <p className="mt-1 font-semibold text-navy">{seoTitle}</p>
                <p className="text-ink-muted">{seoDescription}</p>
                <p className="text-[11px] text-ink-faint">Social image: {featured || og ? "cleared photograph (1200×630 derivative)" : `branded card at /og/${article.slug} after publication`}</p>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-ink-faint">Platforms cache previews; a shared link may keep an older preview for a while even after updates.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
