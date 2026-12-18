import Link from "next/link";

import { prepareStoriesAction, startResearchAction } from "@/app/publishing/actions";
import { ExampleChips } from "@/components/publishing/example-chips";
import { ResearchSubmitButton } from "@/components/publishing/submit-button";
import { aiConfigStatus } from "@/lib/ai/config";
import { supportedClaims } from "@/lib/ai/newsroom";
import { getSession, listSessions } from "@/lib/ai/store";
import { formatDateTime } from "@/lib/utils";

const EXAMPLES = [
  "Check today's Pan-African Parliament proceedings for documented contributions by Kenyan delegates.",
  "Find the latest public-interest news in Nairobi this week.",
];

export async function ResearchWorkspace({ sessionId, error }: { sessionId?: string; error?: string }) {
  const config = aiConfigStatus();
  const [session, history] = await Promise.all([
    sessionId ? getSession(sessionId).catch(() => null) : Promise.resolve(null),
    listSessions(8).catch(() => []),
  ]);
  const report = session?.report;
  const drafts = report?.drafts ?? [];
  const canRetry = report?.stories.some((story, index) => (
    supportedClaims(story).length > 0 && story.coverage.status !== "already-covered"
      && !drafts.some((draft) => draft.storyIndex === index)
  ));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="font-serif text-[30px] font-semibold leading-tight text-navy sm:text-[38px]">AI Publishing Studio</h1>
        <p className="mt-2 text-[14px] leading-6 text-ink-muted">Enter a news topic. The Studio will check sources, find photographs and prepare drafts for your review.</p>
      </header>

      {!config.ready && (
        <p role="status" className="border border-rule bg-cream px-4 py-3 text-[13px] leading-5 text-ink-muted">
          {config.problems.join(" ")}{" "}<Link href="/publishing/settings" className="font-semibold underline">Studio settings</Link>
        </p>
      )}
      {error && <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-900">{error}</p>}

      <form action={startResearchAction} className="overflow-hidden border border-rule bg-white">
        <div className="border-t-4 border-orange px-4 pt-4 sm:px-6 sm:pt-5">
          <label htmlFor="instruction" className="text-[14px] font-semibold text-navy">What should we cover?</label>
          <textarea
            id="instruction"
            name="instruction"
            required
            minLength={3}
            maxLength={1600}
            rows={3}
            placeholder="Enter a topic, person, event or source link"
            className="mt-2 w-full resize-y border border-rule bg-cream/40 px-3 py-3 text-[15px] leading-6 text-navy focus:border-orange focus:outline-none focus:ring-1 focus:ring-orange"
          />
          <ExampleChips examples={EXAMPLES} />
        </div>
        <div className="mt-3 border-t border-rule bg-cream/40 px-4 py-3 sm:px-6">
          <ResearchSubmitButton />
        </div>
      </form>

      {session && (
        <section aria-labelledby="studio-results" className="space-y-3 border border-rule bg-white p-4 sm:p-6">
          <h2 id="studio-results" className="font-serif text-[22px] font-semibold text-navy">{drafts.length || session.articleId ? "Drafts for review" : "Research results"}</h2>
          {session.error && <p role="alert" className="text-[13px] text-red-800">{session.error}</p>}
          {drafts.length > 0 ? (
            <ul className="divide-y divide-rule border-y border-rule">
              {drafts.map((draft) => (
                <li key={draft.articleId} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="min-w-0 font-semibold text-navy">{report?.stories[draft.storyIndex]?.headline ?? "Studio article"}</span>
                  <Link href={"/publishing/articles/" + draft.articleId} className="btn btn-ghost">Review draft</Link>
                </li>
              ))}
            </ul>
          ) : session.articleId ? (
            <Link href={"/publishing/articles/" + session.articleId} className="btn btn-ghost">Review draft</Link>
          ) : report && !canRetry ? (
            <p className="text-[13px] leading-5 text-ink-muted">The Studio found no new story with enough retrieved evidence to draft.</p>
          ) : null}
          {canRetry && session.status !== "preparing-article" && (
            <form action={prepareStoriesAction}>
              <input type="hidden" name="sessionId" value={session.id} />
              <button type="submit" className="btn btn-ghost">Prepare remaining drafts</button>
            </form>
          )}
          {Boolean(report?.sources.length) && (
            <details className="text-[13px]">
              <summary className="cursor-pointer font-semibold text-navy">Sources checked ({report?.sources.length})</summary>
              <ul className="mt-2 space-y-2">
                {report?.sources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-orange-ink underline">{source.title}</a>
                    {source.retrieved === false && <span className="ml-2 text-ink-faint">Page text unavailable</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {history.length > 0 && (
        <details className="border border-rule bg-white px-4 py-3 sm:px-6">
          <summary className="cursor-pointer font-semibold text-navy">Recent research</summary>
          <ul className="mt-2 divide-y divide-rule">
            {history.map((entry) => (
              <li key={entry.id} className="py-2 text-[13px]">
                <Link href={"/publishing?session=" + entry.id} className="font-medium text-navy hover:text-orange-ink">{entry.instruction.slice(0, 115)}</Link>
                <span className="block text-[11px] text-ink-faint">{formatDateTime(entry.createdAt)} · {entry.status.replaceAll("-", " ")}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
