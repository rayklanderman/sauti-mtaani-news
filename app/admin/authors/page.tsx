import Link from "next/link";

import { deleteAuthorAction, saveAuthorAction } from "@/app/actions/admin";
import { Flash } from "@/components/admin/flash";
import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export default async function AuthorsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; edit?: string }>;
}) {
  await requireRole("admin", "editor");
  const params = await searchParams;
  const repo = await getRepository();
  const authors = await repo.listAllAuthors();
  const editing = authors.find((author) => author.id === params.edit);

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Byline</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Authors</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Reporter and contributor profiles attached to articles.</p>
      </div>

      <Flash saved={params.saved === "1"} error={params.error} />

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {authors.map((author) => (
              <tr key={author.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-navy">{author.name}</p>
                  <p className="text-[11px] text-ink-faint">/{author.slug}</p>
                </td>
                <td className="px-4 py-3 text-ink-muted">{author.title ?? "—"}</td>
                <td className="px-4 py-3 text-ink-muted">{author.email ?? "—"}</td>
                <td className="px-4 py-3 text-ink-muted">{author.isActive ? "Active" : "Inactive"}</td>
                <td className="px-4 py-3 text-ink-muted">{formatDateTime(author.updatedAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/admin/authors?edit=${author.id}`}
                      className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink"
                    >
                      Edit
                    </Link>
                    <form action={deleteAuthorAction}>
                      <input type="hidden" name="id" value={author.id} />
                      <button type="submit" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                        Delete
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {!authors.length && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                  No author profiles yet. Add one below.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form key={editing?.id ?? "new"} action={saveAuthorAction} className="space-y-3 border border-rule bg-white p-4">
        <h2 className="font-serif text-lg text-navy">{editing ? `Edit ${editing.name}` : "New author"}</h2>
        {editing && <input type="hidden" name="id" value={editing.id} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="author-name" className="label">Name</label>
            <input id="author-name" name="name" defaultValue={editing?.name} className="input" required minLength={2} maxLength={120} />
          </div>
          <div>
            <label htmlFor="author-slug" className="label">Slug</label>
            <input
              id="author-slug"
              name="slug"
              defaultValue={editing?.slug}
              className="input font-mono text-[12px]"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
            />
          </div>
          <div>
            <label htmlFor="author-title" className="label">Title</label>
            <input id="author-title" name="title" defaultValue={editing?.title ?? ""} className="input" maxLength={120} />
          </div>
          <div>
            <label htmlFor="author-email" className="label">Email</label>
            <input id="author-email" name="email" type="email" defaultValue={editing?.email ?? ""} className="input" maxLength={254} />
          </div>
        </div>

        <div>
          <label htmlFor="author-avatar" className="label">Avatar URL</label>
          <input id="author-avatar" name="avatarUrl" type="url" defaultValue={editing?.avatarUrl ?? ""} className="input" maxLength={2048} />
        </div>

        <div>
          <label htmlFor="author-bio" className="label">Bio</label>
          <textarea id="author-bio" name="bio" defaultValue={editing?.bio ?? ""} rows={3} className="textarea" maxLength={1200} />
        </div>

        <label className="flex items-center gap-2 text-[12px]">
          <input type="checkbox" name="isActive" defaultChecked={editing?.isActive ?? true} /> Active byline
        </label>

        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary">{editing ? "Save changes" : "Create author"}</button>
          {editing && <Link href="/admin/authors" className="btn btn-ghost">Cancel</Link>}
        </div>
      </form>
    </div>
  );
}
