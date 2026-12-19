import Link from "next/link";
import { notFound } from "next/navigation";

import { publishApprovedAction } from "@/app/publishing/actions";
import { attachStudioPhotoAction, editStudioFollowUpAction } from "@/app/publishing/media-actions";
import { ArticleContent } from "@/components/editorial/article-content";
import { NewsImage } from "@/components/editorial/news-image";
import { approvalHash, BLOCKING_CLAIM_STATES, isVerificationState, validateArticleSeo } from "@/lib/ai/editorial";
import { coveragePhotoIds, isEarlierCoverageParagraph } from "@/lib/ai/related-coverage";
import { sourceIdentity } from "@/lib/ai/source-first";
import { findSessionByArticle } from "@/lib/ai/store";
import { requireActor } from "@/lib/auth/session";
import { mediaUrl } from "@/lib/content/media-url";
import { getRepository } from "@/lib/data";
import { validateForPublication } from "@/lib/publishing";
import { absoluteUrl, SITE } from "@/lib/site";
import { STATUS_LABELS } from "@/lib/types";

function MediaDecision({ credit, alt, caption }: { credit?: string | null; alt?: string | null; caption?: string | null }) {
  return (
    <div className="mt-2 grid gap-2 text-[12px]">
      <label>Credit<input name="credit" defaultValue={credit ?? ""} required maxLength={180} className="input block w-full" /></label>
      <label>Alternative text<input name="altText" defaultValue={alt ?? ""} required maxLength={250} className="input block w-full" /></label>
      <label>Caption<input name="caption" defaultValue={caption ?? ""} maxLength={350} className="input block w-full" /></label>
      <label>Rights<select name="rights" required className="select block w-full" defaultValue="">
        <option value="" disabled>Select actual rights</option>
        <option value="owned">Owned by the newsroom</option>
        <option value="licensed">Permission or licence</option>
        <option value="cc-by">Creative Commons Attribution</option>
        <option value="public-domain">Public domain</option>
        <option value="fair-dealing">Fair dealing for this article</option>
      </select></label>
      <label>Editorial-use basis<input name="rightsBasis" required minLength={5} maxLength={800} className="input block w-full" /></label>
      <label>Use as<select name="placement" className="select block w-full"><option value="featured">Featured and sharing photo</option><option value="body">Photo in the article</option></select></label>
      <button type="submit" className="btn btn-primary">Approve and attach photo</button>
    </div>
  );
}

export default async function StudioArticleReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; published?: string; verified?: string }>;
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
    article.featuredMediaId ? repo.getMedia(article.featuredMediaId) : null,
    article.seo.ogMediaId ? repo.getMedia(article.seo.ogMediaId) : null,
    findSessionByArticle(id).catch(() => null),
    validateForPublication(article),
  ]);

  const category = categories.find((section) => section.id === article.categoryId);
  const secondary = categories.filter((section) => article.secondaryCategoryIds?.includes(section.id));
  const author = authors.find((entry) => entry.id === article.authorId);
  const report = session?.report;
  const storyIndex = report?.drafts?.find((draft) => draft.articleId === id)?.storyIndex ?? 0;
  const story = report?.stories[storyIndex];
  const articleSources = new Set([...(story?.sourceUrls ?? []), ...(story?.claims.flatMap((claim) => claim.sourceUrls) ?? [])]);
  const sources = report?.sources.filter((source) => articleSources.has(source.url)) ?? [];
  const unresolved = story?.claims.filter((claim) => (
    !isVerificationState(claim.status) || BLOCKING_CLAIM_STATES.includes(claim.status)
  )) ?? [];
  const originals = report?.submitted ?? [];
  const originalIds = new Set(originals.map(({ url }) => sourceIdentity(url)));
  const candidates = story?.images.map((candidate, index) => ({ ...candidate, index })).filter((candidate) => candidate.kind === "web"
    && (!originalIds.size || candidate.fromSubmittedSource || Boolean(candidate.pageUrl && originalIds.has(sourceIdentity(candidate.pageUrl))))).slice(0, 6) ?? [];
  const candidateEarlier = story?.coverage.slug ? await repo.getPublishedArticleBySlug(story.coverage.slug) : null;
  const earlier = candidateEarlier?.id === article.id ? null : candidateEarlier;
  const earlierPhotos = earlier ? (await Promise.all(coveragePhotoIds(earlier).map((mediaId) => repo.getMedia(mediaId))))
    .filter((photo): photo is NonNullable<typeof photo> => Boolean(photo?.isPublic && ["owned", "licensed", "cc-by", "public-domain", "fair-dealing"].includes(photo.rights))) : [];
  const hasEarlierLink = (article.contentJson.content ?? []).some(isEarlierCoverageParagraph);
  const heroSrc = mediaUrl(featured, "hero");
  const findings = validateArticleSeo({ headline: article.headline, seo: article.seo, featuredMedia: featured, ogMedia: og });
  const blockers = [...validation.blocking, ...findings.filter((finding) => finding.level === "blocking").map((finding) => finding.message)];
  const warnings = [...new Set([...validation.warnings, ...findings.filter((finding) => finding.level === "warning").map((finding) => finding.message)])];
  const published = article.status === "published";
  const canApprove = ["admin", "editor"].includes(actor.role) && article.status !== "archived";
  const publicUrl = absoluteUrl("/news/" + article.slug);
  const workspace = session ? "/publishing?session=" + session.id : "/publishing/articles";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={workspace} className="text-[12px] font-semibold text-orange-ink underline underline-offset-2">
            {session ? "Back to research" : "Articles"}
          </Link>
          <h1 className="mt-2 font-serif text-[28px] font-semibold text-navy">{published ? "Published article" : "Review and publish"}</h1>
          <p className="mt-1 text-[13px] text-ink-muted">{published ? STATUS_LABELS[article.status] : "Check the draft, evidence and photograph before it goes live."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={"/admin/articles/" + id + "/edit"} className="btn btn-ghost">Edit draft</Link>
          {published && <a href={publicUrl} className="btn btn-primary">View public article</a>}
        </div>
      </header>

      {query.error && <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-900">{query.error}</p>}
      {query.published && published && (
        <p role="status" className="border border-emerald-700 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900">
          Published to <Link href="/latest" className="font-semibold underline">Latest</Link> and the assigned sections.
          {query.verified === "1" ? " The public article was verified." : ""}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-5">
        <article aria-label="Article preview" className="border border-rule bg-white p-4 sm:p-6 lg:col-span-3">
          <p className="kicker">{category?.name ?? "Article"}</p>
          <h2 className="mt-2 font-serif text-[28px] font-semibold leading-tight text-navy sm:text-[34px]">{article.headline}</h2>
          {article.standfirst && <p className="mt-2 font-serif text-[17px] leading-6 text-ink-muted">{article.standfirst}</p>}
          {author && <p className="mt-3 text-[12px] text-ink-muted">By {author.name}</p>}
          {heroSrc && featured && (
            <figure className="mt-4">
              <NewsImage src={heroSrc} alt={featured.altText} width={featured.width} height={featured.height} className="aspect-[3/2] w-full" />
              <figcaption className="mt-1.5 text-[12px] text-ink-muted">{featured.caption}{featured.credit ? " · Photo: " + featured.credit : ""}</figcaption>
            </figure>
          )}
          <div className="mt-5"><ArticleContent doc={article.contentJson} featuredMediaId={article.featuredMediaId} /></div>
        </article>

        <aside className="space-y-4 lg:col-span-2">
          <section className="border border-rule bg-white p-4">
            <h2 className="font-serif text-xl text-navy">Sections</h2>
            <p className="mt-2 text-[13px] font-semibold text-navy">{category?.name ?? "Choose a primary section"}</p>
            {secondary.length > 0 && (
              <ul aria-label="Additional sections" className="mt-2 flex flex-wrap gap-1.5">
                {secondary.map((section) => <li key={section.id} className="border border-rule px-2 py-1 text-[12px] text-ink-muted">{section.name}</li>)}
              </ul>
            )}
          </section>

          {sources.length > 0 && (
            <section className="border border-rule bg-white p-4">
              <h2 className="font-serif text-xl text-navy">Source evidence</h2>
              <ul className="mt-2 space-y-2 text-[13px]">
                {sources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-orange-ink underline underline-offset-2">{source.title}</a>
                  </li>
                ))}
              </ul>
              {unresolved.length > 0 && (
                <details className="mt-3 text-[12px] text-ink-muted">
                  <summary className="cursor-pointer font-semibold">Claims excluded from the AI draft</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-4">
                    {unresolved.map((claim, index) => <li key={index}>{claim.text} · {claim.status.replaceAll("-", " ")}</li>)}
                  </ul>
                </details>
              )}
              {report?.provider && <p className="mt-3 text-[11px] text-ink-faint">{report.provider}</p>}
            </section>
          )}

          {canApprove && !published && originals.length > 0 && (
            <section className="space-y-2 border border-rule bg-white p-4">
              <h2 className="font-serif text-xl text-navy">Original post</h2>
              {originals.map((source) => <p key={source.originalUrl} className="text-[13px]"><a className="underline" href={source.attachmentPage ?? source.url} target="_blank" rel="noopener noreferrer">{source.attachmentPage ? "Open attached photograph on the source" : "Open the original source"}</a></p>)}
              {!candidates.length && <p className="text-[13px] text-ink-muted">A usable photo has yet to be retrieved from the original source.</p>}
              <form action={editStudioFollowUpAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="articleId" value={id} />
                <button type="submit" name="operation" value="refresh-photos" className="btn btn-ghost">Find source photos</button>
                <button type="submit" name="operation" value="rewrite" className="btn btn-ghost">Rewrite from supplied sources</button>
              </form>
            </section>
          )}

          {earlier && (
            <section className="space-y-2 border border-rule bg-white p-4">
              <h2 className="font-serif text-xl text-navy">Earlier coverage</h2>
              <Link href={"/news/" + earlier.slug} target="_blank" className="block text-[13px] underline">{earlier.headline}</Link>
              {canApprove && !published && (
                <form action={editStudioFollowUpAction}>
                  <input type="hidden" name="articleId" value={id} />
                  <button name="operation" value={hasEarlierLink ? "remove-earlier" : "add-earlier"} className="btn btn-ghost" type="submit">
                    {hasEarlierLink ? "Remove earlier article link" : "Link earlier article"}
                  </button>
                </form>
              )}
              {earlierPhotos.length > 0 && canApprove && !published && (
                <details className="border-t border-rule pt-2">
                  <summary className="cursor-pointer font-semibold text-navy">Photographs from earlier coverage</summary>
                  {earlierPhotos.map((photo) => (
                    <figure className="mt-3 space-y-2 border border-rule p-2" key={photo.id}>
                      <NewsImage src={mediaUrl(photo, "thumb") ?? mediaUrl(photo, "hero") ?? ""} alt={photo.altText} width={photo.width} height={photo.height} className="aspect-[4/3] w-full" />
                      <figcaption className="text-[12px]">{photo.caption ?? photo.altText}{photo.credit ? " · " + photo.credit : ""}</figcaption>
                      <form action={attachStudioPhotoAction} className="space-y-2">
                        <input type="hidden" name="articleId" value={id} />
                        <input type="hidden" name="reusePhotoId" value={photo.id} />
                        {photo.rights === "fair-dealing" && <label className="block text-[12px]">Editorial-use basis for this article<input className="input block w-full" name="rightsBasis" required minLength={5} maxLength={800} /></label>}
                        <label className="block text-[12px]">Use as<select name="placement" className="select block w-full"><option value="featured">Featured and sharing photo</option><option value="body">Photo in the article</option></select></label>
                        <button type="submit" className="btn btn-ghost">Reuse this photo</button>
                      </form>
                    </figure>
                  ))}
                </details>
              )}
            </section>
          )}

          {candidates.length > 0 && (
            <section className="border border-rule bg-white p-4">
              <h2 className="font-serif text-xl text-navy">{originals.length ? "Photographs from the original source" : "Photo suggestions"}</h2>
              <p className="mt-1 text-[12px] text-ink-muted">Open the source to check the photo, caption and publication rights before choosing it.</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {candidates.map((candidate) => (
                  <figure key={candidate.imageUrl} className="min-w-0 border border-rule">
                    {candidate.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={candidate.imageUrl} alt={candidate.title ?? "Photo candidate"} loading="lazy" referrerPolicy="no-referrer" className="aspect-[4/3] w-full object-contain" />
                    )}
                    <figcaption className="p-2 text-[11px] leading-4 text-ink-muted">
                      {candidate.pageUrl ? <a href={candidate.pageUrl} target="_blank" rel="noopener noreferrer" className="underline">{candidate.title ?? "Photo source"}</a> : (candidate.title ?? "Photo candidate")}
                    </figcaption>
                    {canApprove && !published && (
                      <details className="border-t border-rule p-2">
                        <summary className="cursor-pointer text-[12px] font-semibold text-navy">Use this photo</summary>
                        <form action={attachStudioPhotoAction}>
                          <input type="hidden" name="articleId" value={id} />
                          <input type="hidden" name="candidate" value={candidate.index} />
                          <MediaDecision credit={candidate.credit} alt={candidate.altText} caption={candidate.caption} />
                        </form>
                      </details>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          )}


          {canApprove && !published && (
            <details className="border border-rule bg-white p-4">
              <summary id="attach-photo" className="cursor-pointer font-semibold text-navy">Attach an editor-supplied photograph</summary>
              <form action={attachStudioPhotoAction} className="mt-3 min-w-0">
                <input type="hidden" name="articleId" value={id} />
                <label className="block text-[12px]">Photograph<input type="file" required name="photoFile" accept="image/jpeg,image/png,image/webp,image/avif" className="block max-w-full" /></label>
                <label className="block text-[12px]">Original source URL<input type="url" name="imageSource" defaultValue={originals[0]?.url ?? ""} className="input block w-full" /></label>
                <MediaDecision />
              </form>
            </details>
          )}

          <details className="border border-rule bg-white p-4">
            <summary className="cursor-pointer font-semibold text-navy">SEO and sharing</summary>
            <p className="mt-2 font-semibold text-navy">{article.seo.title ?? article.headline}</p>
            <p className="mt-1 text-[13px] text-ink-muted">{article.seo.description ?? article.standfirst ?? SITE.description}</p>
            <p className="mt-2 break-all text-[12px] text-ink-faint">{article.seo.canonicalUrl ?? publicUrl}</p>
          </details>

          {!published && (
            <section className="border border-rule bg-white p-4">
              <h2 className="font-serif text-xl text-navy">Publication</h2>
              {blockers.length > 0 && <ul role="alert" className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-red-800">{blockers.map((item) => <li key={item}>{item}</li>)}</ul>}
              {warnings.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-ink-muted">{warnings.map((item) => <li key={item}>{item}</li>)}</ul>}
              {canApprove ? (
                <form action={publishApprovedAction} className="mt-3">
                  <input type="hidden" name="articleId" value={id} />
                  <input type="hidden" name="revision" value={approvalHash(article, tags)} />
                  <button type="submit" className="btn btn-accent" disabled={blockers.length > 0}>Approve and publish</button>
                </form>
              ) : (
                <p className="mt-2 text-[13px] text-ink-muted">{article.status === "archived" ? "This article is archived." : "An editor or administrator can publish this draft."}</p>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
