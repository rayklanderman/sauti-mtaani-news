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
  const result = await repo.listAdminArticles({ status, q: params.q, perPage: 40 });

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

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">Headline</th>
              <th className="px-4 py-3">Section</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {result.items.map((article) => (
              <tr key={article.id}>
                <td className="px-4 py-3">
                  <Link href={`/admin/articles/${article.id}/edit`} className="font-medium text-navy hover:text-orange-ink">{article.headline}</Link>
                  <p className="text-[11px] text-ink-faint">/news/{article.slug}</p>
                </td>
                <td className="px-4 py-3 text-ink-muted">{result.items.length ? article.standfirst?.slice(0, 40) ?? "—" : "—"}</td>
                <td className="px-4 py-3">{STATUS_LABELS[article.status]}</td>
                <td className="px-4 py-3 text-ink-muted">{formatDateTime(article.updatedAt)}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/articles/${article.id}/edit`} className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink">Edit</Link>
                </td>
              </tr>
            ))}
            {!result.items.length && (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-ink-muted">No articles match this filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

