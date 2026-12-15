import Link from "next/link";

import { aiConfigStatus } from "@/lib/ai/config";
import { getSession, listSessions } from "@/lib/ai/store";
import { formatDateTime } from "@/lib/utils";
import { followUpResearchAction, prepareStoriesAction, rejectStoryAction, startResearchAction } from "@/app/publishing/actions";

const EXAMPLES = [
  "Find the latest verified news involving Esther Passaris from the past seven days. Check the Pan-African Parliament, Parliament of Kenya and credible independent reporting. Identify stories we have not covered.",
  "Check today's Pan-African Parliament proceedings for documented contributions by Kenyan delegates.",
  "Find official information about new bursary programmes.",
  "Identify public-interest stories we have not covered this week.",
];

const CHIP: Record<string, string> = {
  corroborated: "border-emerald-700 text-emerald-800",
  "primary-source-confirmed": "border-emerald-700 text-emerald-800",
  "attributed-statement": "border-sky-700 text-sky-800",
  "conflicting-evidence": "border-red-700 text-red-800",
  "insufficient-evidence": "border-red-700 text-red-800",
  unverified: "border-red-700 text-red-800",
};

export async function ResearchWorkspace({ sessionId, error }: { sessionId?: string; error?: string }) {
  const status = aiConfigStatus();
  const session = sessionId ? await getSession(sessionId).catch(() => null) : null;
  const history = await listSessions(10).catch(() => []);
  const story = session?.report;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-[26px] font-semibold text-navy">Research</h1>
        <p className="mt-1 max-w-2xl text-[13px] leading-5 text-ink-muted">
          Describe what to look for in plain language. The Studio searches official and independent sources,
          retrieves the actual pages, verifies claims against them, checks what we have already published,
          and presents a report. Nothing is published from research alone.
        </p>
      </div>

      {!status.ready && (
        <p role="status" className="border border-rule bg-cream px-4 py-3 text-[13px] leading-5 text-ink-muted">
          Research is not ready yet: {status.problems.join(" ")} Add the keys in <code>.env.local</code> on the
          server (see Settings), then reload this page.
        </p>
      )}
      {error && (
        <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-900">
          {error}
        </p>
      )}

      <form action={startResearchAction} className="border border-rule bg-white p-4">
        <label htmlFor="instruction" className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-faint">
          Research instruction
        </label>
        <textarea
          id="instruction"
          name="instruction"
          required
          minLength={10}
          rows={4}
          placeholder={EXAMPLES[0]}
          className="mt-2 w-full border border-rule px-3 py-2 text-[14px] leading-6 focus:border-orange focus:outline-none"
        />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-[12px] text-ink-muted">
            Window{" "}
            <select name="days" className="ml-1 border border-rule px-2 py-1.5 text-[13px]" defaultValue="7">
              <option value="1">Past 24 hours</option>
              <option value="7">Past 7 days</option>
              <option value="30">Past 30 days</option>
              <option value="90">Past 90 days</option>
            </select>
          </label>
          <label className="text-[12px] text-ink-muted">
            Depth{" "}
            <select name="depth" className="ml-1 border border-rule px-2 py-1.5 text-[13px]" defaultValue="standard">
              <option value="quick">Quick</option>
              <option value="standard">Standard</option>
              <option value="deep">Deep</option>
            </select>
          </label>
          <button type="submit" className="btn btn-primary ml-auto">
            Start research
          </button>
        </div>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {EXAMPLES.map((example) => (
            <li key={example} className="border border-rule bg-cream px-2 py-1 text-[11px] text-ink-muted">
              {example.length > 90 ? `${example.slice(0, 90)}…` : example}
            </li>
          ))}
        </ul>
      </form>

      {history.length > 0 && (
        <section className="border border-rule bg-white">
          <h2 className="border-b border-rule px-4 py-3 font-serif text-lg text-navy">Research history</h2>
          <ul className="divide-y divide-rule">
            {history.map((entry) => (
              <li key={entry.id} className="px-4 py-2.5 text-[13px]">
                <Link href={`/publishing/research?session=${entry.id}`} className="font-medium text-navy hover:text-orange-ink">
                  {entry.instruction.slice(0, 110)}
                </Link>
                <span className="block text-[11px] text-ink-faint">
                  {formatDateTime(entry.createdAt)} · {entry.status.replaceAll("-", " ")}
                  {entry.report ? ` · ${entry.report.stories.length} stories` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {session && (
        <section className="space-y-4">
          <div className="border border-rule bg-white px-4 py-3 text-[13px] text-ink-muted">
            Session <span className="font-semibold text-navy">{session.status.replaceAll("-", " ")}</span>
            {session.error ? <span className="block text-red-800">{session.error}</span> : null}
            {story ? (
              <span className="block">
                Retrieved {formatDateTime(story.retrievedAt)} · {story.provider} · {story.sources.length} sources ·{" "}
                {story.stories.length} proposed stories
              </span>
            ) : null}
          </div>

          {story && (
            <form action={prepareStoriesAction} className="space-y-4">
              <input type="hidden" name="sessionId" value={session.id} />
              {story.stories.map((s, index) => (
                <article key={`${s.headline}-${index}`} className="border border-rule bg-white p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <input
                      type="checkbox"
                      name="storyIndex"
                      value={index}
                      disabled={s.coverage.status === "already-covered"}
                      aria-label={`Select: ${s.headline}`}
                      className="mt-1.5 size-4 shrink-0 accent-[#ea580c]"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-serif text-[19px] font-semibold text-navy">{s.headline}</h3>
                      <p className="mt-1 text-[13px] leading-5 text-ink-muted">{s.summary}</p>
                      <p className="mt-2 text-[11px] text-ink-faint">
                        {s.eventDate ? `Event date: ${s.eventDate} · ` : ""}
                        Coverage: <span className="font-semibold text-navy">{s.coverage.status.replaceAll("-", " ")}</span>
                        {s.coverage.slug ? (
                          <>
                            {" · "}
                            <Link href={`/news/${s.coverage.slug}`} className="underline hover:text-orange-ink">
                              existing article
                            </Link>
                          </>
                        ) : null}
                        {s.categorySlug ? ` · Suggested section: ${s.categorySlug}` : ""}
                      </p>
                      {s.claims.length > 0 && (
                        <ul className="mt-3 space-y-1.5">
                          {s.claims.map((claim, i) => (
                            <li key={i} className="text-[13px] leading-5">
                              <span className={`mr-2 inline-block border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${CHIP[claim.status] ?? CHIP.unverified}`}>
                                {claim.status.replaceAll("-", " ")}
                              </span>
                              {claim.text}
                              {claim.sourceUrls.map((url) => (
                                <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="ml-1.5 text-orange-ink underline underline-offset-2">
                                  source
                                </a>
                              ))}
                            </li>
                          ))}
                        </ul>
                      )}
                      {s.questions.length > 0 && <p className="mt-2 text-[12px] text-ink-muted">Open questions: {s.questions.join("; ")}</p>}
                      {s.contradictions.length > 0 && <p className="mt-1 text-[12px] text-red-800">Conflicts: {s.contradictions.join("; ")}</p>}
                      {s.images.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-3">
                          {s.images.slice(0, 4).map((image, i) => (
                            <figure key={i} className="w-36">
                              {image.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={image.imageUrl} alt={image.title ?? "Photograph candidate"} className="h-24 w-36 border border-rule object-cover" loading="lazy" />
                              ) : (
                                <div className="flex h-24 w-36 items-center justify-center border border-rule bg-cream text-[10px] text-ink-faint">Library media</div>
                              )}
                              <figcaption className="mt-1 text-[10px] leading-4 text-ink-faint">
                                {image.title ?? "Untitled"} · rights: <span className="font-semibold">{image.rights}</span>
                              </figcaption>
                            </figure>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))}
              {story.sources.length > 0 && (
                <details className="border border-rule bg-white px-4 py-3">
                  <summary className="cursor-pointer text-[13px] font-semibold text-navy">Retrieved sources ({story.sources.length})</summary>
                  <ul className="mt-2 space-y-1 text-[12px]">
                    {story.sources.map((source) => (
                      <li key={source.url}>
                        <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-orange-ink underline underline-offset-2">
                          {source.title}
                        </a>
                        {source.publishedAt ? <span className="text-ink-faint"> · {source.publishedAt}</span> : null}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" className="btn btn-primary">
                  Prepare selected stories as drafts
                </button>
                <span className="text-[12px] text-ink-faint">Drafts only — publication always needs explicit approval below.</span>
              </div>
            </form>
          )}

          {story?.stories.map((s, index) => (
            <form key={index} action={rejectStoryAction} className="inline">
              <input type="hidden" name="sessionId" value={session.id} />
              <input type="hidden" name="storyIndex" value={index} />
              <button type="submit" className="text-[11px] font-semibold text-ink-faint underline underline-offset-2 hover:text-red-800">
                Reject “{s.headline.slice(0, 48)}…”
              </button>
            </form>
          ))}

          <form action={followUpResearchAction} className="border border-rule bg-white p-4">
            <input type="hidden" name="sessionId" value={session.id} />
            <label htmlFor="followup" className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-faint">
              Follow-up instruction
            </label>
            <input
              id="followup"
              name="instruction"
              required
              placeholder="e.g. Search deeper and find another independent source; verify this quotation; find photographs of the actual event"
              className="mt-2 w-full border border-rule px-3 py-2 text-[14px] focus:border-orange focus:outline-none"
            />
            <button type="submit" className="btn mt-3">
              Search further
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
