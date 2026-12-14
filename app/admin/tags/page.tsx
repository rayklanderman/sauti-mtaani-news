import { deleteTagAction, saveTagAction } from "@/app/actions/admin";
import { Flash } from "@/components/admin/flash";
import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime, pluralize } from "@/lib/utils";

export default async function TagsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireRole("admin", "editor", "contributor");
  const params = await searchParams;
  const repo = await getRepository();
  const tags = await repo.listAllTags();

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Taxonomy</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Tags</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Cross-cutting topics used to connect articles across desks.</p>
      </div>

      <Flash saved={params.saved === "1"} error={params.error} />

      <form action={saveTagAction} className="flex flex-wrap items-end gap-2 border border-rule bg-white p-4">
        <div className="min-w-[220px] flex-1">
          <label htmlFor="tag-name" className="label">New tag</label>
          <input id="tag-name" name="name" className="input" placeholder="e.g. Nairobi County" required minLength={2} maxLength={64} />
        </div>
        <button type="submit" className="btn btn-primary">Add tag</button>
      </form>

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">Tag</th>
              <th className="px-4 py-3">Articles</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {tags.map((tag) => (
              <tr key={tag.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-navy">{tag.name}</p>
                  <p className="text-[11px] text-ink-faint">/{tag.slug}</p>
                </td>
                <td className="px-4 py-3 text-ink-muted">
                  {typeof tag.articleCount === "number" ? pluralize(tag.articleCount, "article") : "—"}
                </td>
                <td className="px-4 py-3 text-ink-muted">{formatDateTime(tag.createdAt)}</td>
                <td className="px-4 py-3 text-right">
                  <form action={deleteTagAction}>
                    <input type="hidden" name="id" value={tag.id} />
                    <button type="submit" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                      Delete
                    </button>
                  </form>
                </td>
              </tr>
            ))}
            {!tags.length && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-ink-muted">No tags yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
