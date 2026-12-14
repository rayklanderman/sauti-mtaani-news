import Link from "next/link";

import { updateSubscriberStatusAction } from "@/app/actions/admin";
import { Flash } from "@/components/admin/flash";
import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { Subscriber } from "@/lib/types";
import { formatDateTime, parsePageParam } from "@/lib/utils";

const STATUSES: Subscriber["status"][] = ["pending", "confirmed", "unsubscribed"];

export default async function SubscribersPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; page?: string; status?: string }>;
}) {
  await requireRole("admin", "editor");
  const params = await searchParams;
  const status = STATUSES.includes(params.status as Subscriber["status"])
    ? (params.status as Subscriber["status"])
    : undefined;
  const repo = await getRepository();
  const result = await repo.listSubscribers({ page: parsePageParam(params.page), status, perPage: 40 });
  const statusQuery = status ? `&status=${status}` : "";

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Audience</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Subscribers</h1>
        <p className="mt-1 text-[13px] text-ink-muted">Consent records for the newsletter. Only staff can change status.</p>
      </div>

      <Flash saved={params.saved === "1"} error={params.error} />

      <form action="/admin/subscribers" method="get" className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="subscriber-status" className="label">Status</label>
          <select id="subscriber-status" name="status" defaultValue={status ?? ""} className="select max-w-[180px]">
            <option value="">All subscribers</option>
            {STATUSES.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-ghost">Filter</button>
      </form>

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Consent</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Change status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {result.items.map((subscriber) => (
              <tr key={subscriber.id}>
                <td className="px-4 py-3 font-medium text-navy">{subscriber.email}</td>
                <td className="px-4 py-3 text-ink-muted">{subscriber.status}</td>
                <td className="px-4 py-3 text-ink-muted">
                  v{subscriber.consentVersion}
                  <br />
                  {formatDateTime(subscriber.consentAt)}
                </td>
                <td className="px-4 py-3 text-ink-muted">{formatDateTime(subscriber.createdAt)}</td>
                <td className="px-4 py-3 text-ink-muted">{subscriber.source ?? "—"}</td>
                <td className="px-4 py-3">
                  <form action={updateSubscriberStatusAction} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={subscriber.id} />
                    <select
                      name="status"
                      defaultValue={subscriber.status}
                      aria-label={`Status for ${subscriber.email}`}
                      className="select max-w-[150px]"
                    >
                      {STATUSES.map((item) => (
                        <option key={item} value={item}>{item}</option>
                      ))}
                    </select>
                    <button type="submit" className="btn btn-ghost">Save</button>
                  </form>
                </td>
              </tr>
            ))}
            {!result.items.length && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">No subscribers match this filter.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-muted">
        <p>{result.total} subscriber{result.total === 1 ? "" : "s"} · page {result.page} of {result.totalPages}</p>
        <div className="flex gap-2">
          {result.page > 1 && (
            <Link href={`/admin/subscribers?page=${result.page - 1}${statusQuery}`} className="btn btn-ghost">Previous</Link>
          )}
          {result.page < result.totalPages && (
            <Link href={`/admin/subscribers?page=${result.page + 1}${statusQuery}`} className="btn btn-ghost">Next</Link>
          )}
        </div>
      </div>
    </div>
  );
}
