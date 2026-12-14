import Link from "next/link";

import { requireUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";
import { STATUS_LABELS } from "@/lib/types";

export default async function AdminDashboard() {
  const user = await requireUser();
  const repo = await getRepository();
  const [stats, drafts, published] = await Promise.all([
    repo.getAnalytics().catch(() => null),
    repo.listAdminArticles({ status: "draft", perPage: 5 }).catch(() => null),
    repo.listPublishedArticles({ perPage: 5 }).catch(() => null),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="kicker">Newsroom</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Good to see you, {user.displayName}</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Your role: {user.role}. Publishing permissions are enforced by the server and the database.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Published", value: stats?.publishedCount ?? 0 },
          { label: "Drafts / review", value: stats?.draftCount ?? 0 },
          { label: "Views (30 days)", value: stats?.viewsLast30Days ?? 0 },
          { label: "Confirmed subscribers", value: stats?.subscribers.confirmed ?? 0 },
        ].map((item) => (
          <div key={item.label} className="border border-rule bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-ink-faint">{item.label}</p>
            <p className="mt-2 font-serif text-[28px] leading-none text-navy">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="border border-rule bg-white">
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <h2 className="font-serif text-lg text-navy">Drafts and review</h2>
            <Link href="/admin/articles" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink">All articles</Link>
          </div>
          <ul className="divide-y divide-rule">
            {(drafts?.items ?? []).map((article) => (
              <li key={article.id} className="px-4 py-3">
                <Link href={`/admin/articles/${article.id}`} className="font-serif text-[15px] text-navy hover:text-orange-ink">{article.headline}</Link>
                <p className="mt-0.5 text-[11px] text-ink-faint">{STATUS_LABELS[article.status]} · updated {formatDateTime(article.updatedAt)}</p>
              </li>
            ))}
            {!drafts?.items.length && <li className="px-4 py-6 text-[13px] text-ink-muted">No drafts waiting.</li>}
          </ul>
        </section>

        <section className="border border-rule bg-white">
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <h2 className="font-serif text-lg text-navy">Recently published</h2>
            <Link href="/latest" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink">Public site</Link>
          </div>
          <ul className="divide-y divide-rule">
            {(published?.items ?? []).map((article) => (
              <li key={article.id} className="px-4 py-3">
                <Link href={`/news/${article.slug}`} className="font-serif text-[15px] text-navy hover:text-orange-ink">{article.headline}</Link>
                <p className="mt-0.5 text-[11px] text-ink-faint">{formatDateTime(article.publishedAt)} · {article.readingMinutes} min read</p>
              </li>
            ))}
            {!published?.items.length && <li className="px-4 py-6 text-[13px] text-ink-muted">Nothing published yet. The imported report is in drafts.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
