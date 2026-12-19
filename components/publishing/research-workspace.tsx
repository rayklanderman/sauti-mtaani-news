import Link from "next/link";

import { prepareStoriesAction, resumeSourcesAction, startResearchAction } from "@/app/publishing/actions";
import { ExampleChips } from "@/components/publishing/example-chips";
import { SourcePrompt } from "@/components/publishing/source-prompt";
import { ResearchSubmitButton } from "@/components/publishing/submit-button";
import { aiConfigStatus } from "@/lib/ai/config";
import { supportedClaims } from "@/lib/ai/newsroom";
import { sourceIdentity, submittedLinks } from "@/lib/ai/source-first";
import { getSession, listSessions } from "@/lib/ai/store";
import { getRepository } from "@/lib/data";
import { STATUS_LABELS } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const EXAMPLES = [
  "Check today's Pan-African Parliament proceedings for documented contributions by Kenyan delegates.",
  "Find the latest public-interest news in Nairobi this week.",
];

const RETRIEVAL: Record<string, string> = {
  "public-page": "Public page retrieved",
  "public-embed": "Official embed excerpt",
  "public-metadata": "Public page excerpt",
  "editor-text": "Text supplied by editor",
  unavailable: "Content unavailable",
};

export async function ResearchWorkspace({ sessionId, error }: { sessionId?: string; error?: string }) {
  const config = aiConfigStatus();
  const repo = await getRepository();
  const [session, history] = await Promise.all([
    sessionId ? getSession(sessionId).catch(() => null) : Promise.resolve(null),
    listSessions(8).catch(() => []),
  ]);
  const report = session?.report;
  const drafts = report?.drafts ?? [];
  const articleIds = [...new Set([...drafts.map((draft) => draft.articleId), ...(session?.articleId ? [session.articleId] : [])])];
  const articles = (await Promise.all(articleIds.map((id) => repo.getArticleById(id).catch(() => null)))).filter((article) => article !== null);
  const submitted = report?.submitted ?? [];
  const originalLinks = session ? submittedLinks(session.instruction) : [];
  const canRetry = report?.stories.some((story, index) => (
    supportedClaims(story).length > 0 && story.coverage.status !== "already-covered"
      && !drafts.some((draft) => draft.storyIndex === index)
  ));
  const previousMismatch = !submitted.length && originalLinks.length > 0 && drafts.length > 0
    && drafts.every(({ storyIndex }) => !report?.stories[storyIndex]?.sourceUrls.some((url) =>
      originalLinks.some((original) => sourceIdentity(original) === sourceIdentity(url)),
    ));

  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6">
      <header>
        <h1 className="font-serif text-[30px] font-semibold leading-tight text-navy sm:text-[38px]">AI Publishing Studio</h1>
        <p className="mt-2 text-[14px] leading-6 text-ink-muted">Start with a source link or a topic. Review the evidence, drafts and suggested photographs in one place.</p>
      </header>

      {!config.ready && (
        <p role="status" className="border border-rule bg-cream px-4 py-3 text-[13px] text-ink-muted">
          {config.problems.join(" ")}{" "}<Link href="/publishing/settings" className="font-semibold underline">Studio settings</Link>
        </p>
      )}
      {error && <p role="alert" className="break-words border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-900">{error}</p>}

      <form id="studio-prompt" action={startResearchAction} className="min-w-0 overflow-hidden border border-rule bg-white">
        {session && <input type="hidden" name="sessionId" value={session.id} />}
        <div className="border-t-4 border-orange px-4 pt-4 sm:px-6 sm:pt-5">
          <SourcePrompt />
          <ExampleChips examples={EXAMPLES} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label htmlFor="studio-mode" className="text-[13px] font-semibold text-navy">Mode</label>
            <select id="studio-mode" name="mode" className="select min-w-0 max-w-full" defaultValue="auto">
              <option value="auto">From your instruction</option>
              <option value="research">Research only</option>
              <option value="draft">Save draft</option>
              <option value="publish">Publish</option>
              <option value="schedule">Schedule</option>
            </select>
          </div>
          <details className="mt-3 border-t border-rule pt-3 text-[13px] text-ink-muted">
            <summary className="cursor-pointer font-semibold text-navy">Source attachments and settings</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0">Provider
                <select name="provider" className="select mt-1 block w-full">
                  <option value="">Project default</option>
                  {config.hasGroqKey && <option value="groq">Groq</option>}
                  {config.hasOpenRouterKey && <option value="openrouter">OpenRouter</option>}
                </select>
              </label>
              <label className="block min-w-0">Model ID (optional)<input name="model" className="input mt-1 block w-full" placeholder="Configured model" maxLength={120} /></label>
              <label className="block min-w-0">Publication time (EAT)<input type="datetime-local" name="scheduleAt" className="input mt-1 block w-full min-w-0" /></label>
              <label className="block min-w-0">Screenshot or text document<input type="file" name="sourceFile" accept="image/jpeg,image/png,image/webp,image/avif,.txt,.md" className="mt-1 block w-full min-w-0 max-w-full text-[12px]" /></label>
              <label className="block min-w-0 sm:col-span-2">Original post text<textarea name="sourceText" rows={3} maxLength={12000} className="input mt-1 block w-full" placeholder="Paste the text if the platform blocks access" /></label>
            </div>
          </details>
        </div>
        <div className="mt-3 border-t border-rule bg-cream/40 px-4 py-3 sm:px-6"><ResearchSubmitButton /></div>
      </form>

      {session && (
        <section aria-labelledby="studio-results" className="min-w-0 space-y-3 border border-rule bg-white p-4 sm:p-6">
          <h2 id="studio-results" className="font-serif text-[22px] font-semibold text-navy">{articles.length ? (articles.some((article) => article.status === "draft") ? "Drafts for review" : "Current articles") : "Research results"}</h2>
          <p className="break-words text-[13px] text-ink-muted">{session.instruction}</p>
          {session.error && !error && <p role="alert" className="break-words text-[13px] text-red-800">{session.error}</p>}
          {previousMismatch && <p className="border border-rule bg-cream p-3 text-[13px] text-ink-muted">These saved drafts came from broader research and do not cite the submitted link. Review them separately from the original post.</p>}
          {articles.length > 0 && (
            <ul className="divide-y divide-rule border-y border-rule">
              {articles.map((article) => (
                <li key={article.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <label className="flex min-w-0 items-start gap-2 text-navy">
                    {article.status !== "published" && <input className="mt-1" type="checkbox" name="draftId" form="studio-prompt" value={article.id} />}
                    <span className="break-words"><span className="font-semibold">{article.headline}</span><span className="block text-[11px] text-ink-faint">{STATUS_LABELS[article.status]}</span></span>
                  </label>
                  <Link href={article.status === "published" ? "/news/" + article.slug : "/publishing/articles/" + article.id} className="btn btn-ghost">
                    {article.status === "published" ? "Open public article" : "Review draft"}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(submitted.length > 0 || originalLinks.length > 0) && (
            <section aria-label="Original sources" className="space-y-2">
              <h3 className="text-[14px] font-semibold text-navy">Original sources</h3>
              {submitted.length > 0 ? submitted.map((source) => (
                <div key={source.originalUrl} className="min-w-0 border border-rule p-2 text-[13px]">
                  <a href={source.url} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-orange-ink underline">{source.title}</a>
                  <p className="break-words text-[12px] text-ink-muted">{RETRIEVAL[source.retrieval]}{source.author ? " · " + source.author : ""}</p>
                  {source.originalUrl !== source.url && <a href={source.originalUrl} target="_blank" rel="noopener noreferrer" className="break-all text-[11px] text-ink-muted underline">Submitted link</a>}
                </div>
              )) : originalLinks.map((url) => <p key={url} className="break-all text-[12px]"><a href={url} className="text-orange-ink underline" target="_blank" rel="noopener noreferrer">{url}</a></p>)}
            </section>
          )}
          {report?.notes.map((note) => <p key={note} className="text-[13px] text-ink-muted">{note}</p>)}
          {report?.stories.some((story) => story.coverage.slug) && (
            <ul className="space-y-2 text-[13px]">{report.stories.filter((story) => story.coverage.slug).map((story) => (
              <li key={story.id ?? story.headline}><Link href={"/news/" + story.coverage.slug} className="text-orange-ink underline">Existing coverage</Link>{" · "}{story.headline}</li>
            ))}</ul>
          )}
          {canRetry && session.status !== "preparing-article" && (
            <form action={prepareStoriesAction}>
              <input type="hidden" name="sessionId" value={session.id} />
              <button type="submit" className="btn btn-ghost">Prepare remaining drafts</button>
            </form>
          )}
          {articles.length === 0 && (session.status === "failed" || submitted.some((source) => source.retrieval === "unavailable") || (!submitted.length && originalLinks.length > 0)) && (
            <form action={resumeSourcesAction} className="border-t border-rule pt-3">
              <input type="hidden" name="sessionId" value={session.id} />
              <label className="block text-[13px] font-semibold text-navy">Original post text
                <textarea name="sourceText" className="input mt-1 block w-full" rows={3} maxLength={12000} placeholder="Paste the text if the public link is blocked" />
              </label>
              <button type="submit" className="btn btn-ghost mt-2">Resume research</button>
            </form>
          )}
          {Boolean(report?.sources.length) && (
            <details className="text-[13px]">
              <summary className="cursor-pointer font-semibold text-navy">All sources checked ({report?.sources.length})</summary>
              <ul className="mt-2 space-y-2">
                {report?.sources.map((source, index) => (
                  <li key={source.url + index} className="break-words">
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="break-all text-orange-ink underline">{source.title}</a>
                    {source.retrieved === false && <span className="ml-2 text-ink-faint">Page text unavailable</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {history.length > 0 && (
        <details className="min-w-0 border border-rule bg-white px-4 py-3 sm:px-6">
          <summary className="cursor-pointer font-semibold text-navy">Recent research</summary>
          <ul className="mt-2 divide-y divide-rule">
            {history.map((entry) => (
              <li key={entry.id} className="break-words py-2 text-[13px]">
                <Link href={"/publishing?session=" + entry.id} className="font-medium text-navy hover:text-orange-ink">{entry.instruction.slice(0, 115)}</Link>
                <span className="block text-[11px] text-ink-faint">{formatDateTime(entry.createdAt)} · {entry.status.replaceAll("-", " ")}{entry.report?.drafts?.length ? " · " + entry.report.drafts.length + " drafts" : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
