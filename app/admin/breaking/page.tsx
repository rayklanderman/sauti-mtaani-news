import Link from "next/link";

import { deleteBreakingAction, saveBreakingAction } from "@/app/actions/admin";
import { Flash } from "@/components/admin/flash";
import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

function dateTimeValue(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default async function BreakingPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; edit?: string }>;
}) {
  await requireRole("admin", "editor");
  const params = await searchParams;
  const repo = await getRepository();
  const [stories, articles] = await Promise.all([
    repo.listAllBreaking(),
    repo.listAdminArticles({ perPage: 100 }),
  ]);
  const editing = stories.find((story) => story.id === params.edit);

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Ticker</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Breaking news</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Short alerts shown across the site while active.</p>
      </div>

      <Flash saved={params.saved === "1"} error={params.error} />

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">Alert</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Window</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {stories.map((story) => (
              <tr key={story.id}>
                <td className="max-w-[360px] px-4 py-3">
                  <p className="font-medium text-navy">{story.text}</p>
                  <p className="text-[11px] text-ink-faint">
                    {story.articleSlug ? `/news/${story.articleSlug}` : story.url ?? "No link"}
                  </p>
                </td>
                <td className="px-4 py-3 text-ink-muted">{story.priority}</td>
                <td className="px-4 py-3 text-ink-muted">
                  {formatDateTime(story.startsAt)}
                  <br />
                  {story.endsAt ? `to ${formatDateTime(story.endsAt)}` : "no end"}
                </td>
                <td className="px-4 py-3 text-ink-muted">{story.isActive ? "Active" : "Paused"}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/admin/breaking?edit=${story.id}`}
                      className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink"
                    >
                      Edit
                    </Link>
                    <form action={deleteBreakingAction}>
                      <input type="hidden" name="id" value={story.id} />
                      <button type="submit" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                        Delete
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {!stories.length && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">No breaking alerts yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form key={editing?.id ?? "new"} action={saveBreakingAction} className="space-y-3 border border-rule bg-white p-4">
        <h2 className="font-serif text-lg text-navy">{editing ? "Edit alert" : "New alert"}</h2>
        {editing && <input type="hidden" name="id" value={editing.id} />}

        <div>
          <label htmlFor="breaking-text" className="label">Alert text</label>
          <input id="breaking-text" name="text" defaultValue={editing?.text} className="input" required minLength={5} maxLength={240} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="breaking-article" className="label">Linked article</label>
            <select id="breaking-article" name="articleId" defaultValue={editing?.articleId ?? ""} className="select">
              <option value="">No linked article</option>
              {articles.items.map((article) => (
                <option key={article.id} value={article.id}>{article.headline}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="breaking-url" className="label">External URL</label>
            <input id="breaking-url" name="url" type="url" defaultValue={editing?.url ?? ""} className="input" maxLength={2048} />
          </div>
          <div>
            <label htmlFor="breaking-starts" className="label">Starts</label>
            <input
              id="breaking-starts"
              name="startsAt"
              type="datetime-local"
              defaultValue={dateTimeValue(editing?.startsAt)}
              className="input"
            />
            <p className="help">Leave blank to start immediately.</p>
          </div>
          <div>
            <label htmlFor="breaking-ends" className="label">Ends</label>
            <input
              id="breaking-ends"
              name="endsAt"
              type="datetime-local"
              defaultValue={dateTimeValue(editing?.endsAt)}
              className="input"
            />
            <p className="help">Leave blank to run until paused.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="breaking-priority" className="label">Priority</label>
            <input
              id="breaking-priority"
              name="priority"
              type="number"
              min={0}
              max={100}
              defaultValue={editing?.priority ?? 0}
              className="input max-w-[120px]"
            />
          </div>
          <label className="flex items-center gap-2 pb-3 text-[12px]">
            <input type="checkbox" name="isActive" defaultChecked={editing?.isActive ?? true} /> Live on the site
          </label>
        </div>

        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary">{editing ? "Save changes" : "Create alert"}</button>
          {editing && <Link href="/admin/breaking" className="btn btn-ghost">Cancel</Link>}
        </div>
      </form>
    </div>
  );
}
