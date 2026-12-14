import Link from "next/link";

import { deleteCategoryAction, saveCategoryAction } from "@/app/actions/admin";
import { Flash } from "@/components/admin/flash";
import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export default async function CategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; edit?: string }>;
}) {
  await requireRole("admin", "editor");
  const params = await searchParams;
  const repo = await getRepository();
  const categories = await repo.listAllCategories();
  const editing = categories.find((category) => category.id === params.edit);

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Desks</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Categories</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Sections shown in navigation and on the public site.</p>
      </div>

      <Flash saved={params.saved === "1"} error={params.error} />

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Position</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {categories.map((category) => (
              <tr key={category.id}>
                <td className="px-4 py-3">
                  <p className="font-medium text-navy">{category.name}</p>
                  <p className="text-[11px] text-ink-faint">/{category.slug}</p>
                </td>
                <td className="max-w-[320px] px-4 py-3 text-ink-muted">{category.description ?? "—"}</td>
                <td className="px-4 py-3 text-ink-muted">{category.position}</td>
                <td className="px-4 py-3 text-ink-muted">{category.isActive ? "Active" : "Hidden"}</td>
                <td className="px-4 py-3 text-ink-muted">{formatDateTime(category.updatedAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/admin/categories?edit=${category.id}`}
                      className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink"
                    >
                      Edit
                    </Link>
                    <form action={deleteCategoryAction}>
                      <input type="hidden" name="id" value={category.id} />
                      <button type="submit" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                        Delete
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {!categories.length && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                  No categories yet. Add the first section below.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form key={editing?.id ?? "new"} action={saveCategoryAction} className="space-y-3 border border-rule bg-white p-4">
        <h2 className="font-serif text-lg text-navy">{editing ? `Edit ${editing.name}` : "New category"}</h2>
        {editing && <input type="hidden" name="id" value={editing.id} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="category-name" className="label">Name</label>
            <input id="category-name" name="name" defaultValue={editing?.name} className="input" required maxLength={80} />
          </div>
          <div>
            <label htmlFor="category-slug" className="label">Slug</label>
            <input
              id="category-slug"
              name="slug"
              defaultValue={editing?.slug}
              className="input font-mono text-[12px]"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
            />
          </div>
        </div>

        <div>
          <label htmlFor="category-description" className="label">Description</label>
          <textarea id="category-description" name="description" defaultValue={editing?.description ?? ""} rows={2} className="textarea" maxLength={600} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="category-seo-title" className="label">SEO title</label>
            <input id="category-seo-title" name="seoTitle" defaultValue={editing?.seoTitle ?? ""} className="input" maxLength={70} />
          </div>
          <div>
            <label htmlFor="category-seo-description" className="label">SEO description</label>
            <input id="category-seo-description" name="seoDescription" defaultValue={editing?.seoDescription ?? ""} className="input" maxLength={200} />
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="category-position" className="label">Position</label>
            <input id="category-position" name="position" type="number" min={0} max={1000} defaultValue={editing?.position ?? 0} className="input max-w-[120px]" />
          </div>
          <label className="flex items-center gap-2 pb-3 text-[12px]">
            <input type="checkbox" name="isActive" defaultChecked={editing?.isActive ?? true} /> Show on the public site
          </label>
        </div>

        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary">{editing ? "Save changes" : "Create category"}</button>
          {editing && <Link href="/admin/categories" className="btn btn-ghost">Cancel</Link>}
        </div>
      </form>
    </div>
  );
}
