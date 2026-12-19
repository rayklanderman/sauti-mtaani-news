import Link from "next/link";

import { requireUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { STATUS_LABELS, type ArticleStatus } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const FILTERS: (ArticleStatus | "all")[] = ["all", "draft", "review", "scheduled", "published", "archived"];

export default async function ArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const status = FILTERS.includes(params.status as ArticleStatus) ? (params.status as ArticleStatus) : "all";
  const repo = await getRepository();
  const [result, sections] = await Promise.all([
    repo.listAdminArticles({ status, q: params.q, perPage: 40 }), repo.listCategories(true),
  ]);
  const sectionById = new Map(sections.map((section) => [section.id, section.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker">Editorial</p>
          <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Articles</h1>
        </div>
        <Link href="/admin/articles/new" className="btn btn-accent">New article</Link>
      </div>

      <form action="/admin/articles" method="get" className="flex flex-wrap gap-2">
        <input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search headlines" className="input max-w-xs" />
        <select name="status" defaultValue={status} className="select max-w-[180px]">
          {FILTERS.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <button type="submit" className="btn btn-ghost">Filter</button>
      </form>

      <div className="min-w-0 border border-rule bg-white">
        <table role="table" className="block w-full text-left text-[13px] sm:table">
          <thead role="rowgroup" className="hidden bg-cream text-[10px] sm:table-header-group uppercase tracking-[0.1em] text-ink-muted">
            <tr role="row">
              <th role="columnheader" className="px-4 py-3">Headline</th>
              <th role="columnheader" className="px-4 py-3">Section</th>
              <th role="columnheader" className="px-4 py-3">Status</th>
              <th role="columnheader" className="px-4 py-3">Updated</th>
              <th role="columnheader" className="px-4 py-3" />
            </tr>
          </thead>
          <tbody role="rowgroup" className="block divide-y divide-rule sm:table-row-group">
            {result.items.map((article) => (
              <tr role="row" key={article.id} className="grid grid-cols-2 gap-y-2 px-3 py-3 sm:table-row sm:p-0">
                <td role="cell" className="col-span-2 block min-w-0 break-words sm:table-cell sm:px-4 sm:py-3">
                  <Link href={`/admin/articles/${article.id}/edit`} className="font-medium text-navy hover:text-orange-ink">{article.headline}</Link>
                  <p className="break-all text-[11px] text-ink-faint">/news/{article.slug}</p>
                </td>
                <td role="cell" className="block min-w-0 break-words text-ink-muted sm:table-cell sm:px-4 sm:py-3"><span className="mr-1 font-medium sm:hidden">Section{" "}</span>{sectionById.get(article.categoryId) ?? "Uncategorised"}</td>
                <td role="cell" className="block sm:table-cell sm:px-4 sm:py-3">{STATUS_LABELS[article.status]}</td>
                <td role="cell" className="block text-ink-muted sm:table-cell sm:px-4 sm:py-3">{formatDateTime(article.updatedAt)}</td>
                <td role="cell" className="block text-right sm:table-cell sm:px-4 sm:py-3">
                  <Link href={`/admin/articles/${article.id}/edit`} className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink">Edit</Link>
                </td>
              </tr>
            ))}
            {!result.items.length && (
              <tr role="row"><td role="cell" colSpan={5} className="px-4 py-10 text-center text-ink-muted">No articles match this filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
