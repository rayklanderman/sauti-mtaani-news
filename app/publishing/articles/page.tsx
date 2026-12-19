import Link from "next/link";

import { getRepository } from "@/lib/data";
import { STATUS_LABELS, type ArticleStatus } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const FILTERS: (ArticleStatus | "all")[] = ["all", "draft", "review", "scheduled", "published", "archived"];

export default async function StudioArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; error?: string }>;
}) {
  const { status, error } = await searchParams;
  const active = FILTERS.includes(status as never) ? (status as ArticleStatus | "all") : "all";
  const repo = await getRepository();
  const [{ items, total }, sections] = await Promise.all([repo.listAdminArticles({
    status: active === "all" ? "all" : (active as ArticleStatus),
    perPage: 50,
  }), repo.listCategories(true)]);
  const sectionById = new Map(sections.map((section) => [section.id, section.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-[26px] font-semibold text-navy">Articles</h1>
          <p className="mt-1 text-[13px] text-ink-muted">{total} articles. Open an article to review its draft or published version.</p>
        </div>
        <Link href="/publishing" className="btn btn-accent">Start with AI</Link>
      </div>
      {error && (
        <p role="alert" className="border border-red-300 bg-red-50 px-4 py-3 text-[13px] text-red-900">{error}</p>
      )}
      <div className="flex flex-wrap gap-1.5" aria-label="Filter by status">
        {FILTERS.map((filter) => (
          <Link
            key={filter}
            href={`/publishing/articles?status=${filter}`}
            className={`border px-3 py-1.5 text-[12px] font-semibold ${filter === active ? "border-navy bg-navy text-white" : "border-rule bg-white text-navy hover:border-orange"}`}
          >
            {filter === "all" ? "All" : STATUS_LABELS[filter as ArticleStatus]}
          </Link>
        ))}
      </div>
      <section className="border border-rule bg-white">
        <ul className="divide-y divide-rule">
          {items.map((article) => (
            <li key={article.id} className="px-4 py-3">
              <Link href={`/publishing/articles/${article.id}`} className="font-serif text-[16px] text-navy hover:text-orange-ink">
                {article.headline}
              </Link>
              <p className="mt-0.5 break-all text-[11px] text-ink-faint">
                {sectionById.get(article.categoryId) ?? "Unassigned"} · {STATUS_LABELS[article.status]} · /news/{article.slug} · updated {formatDateTime(article.updatedAt)}
              </p>
            </li>
          ))}
          {!items.length && <li className="px-4 py-8 text-[13px] text-ink-muted">No articles in this view yet.</li>}
        </ul>
      </section>
    </div>
  );
}
