import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { formatDateTime } from "@/lib/utils";

export default async function AuditPage() {
  await requireRole("admin");
  const repo = await getRepository();
  const entries = await repo.listAudit(200);

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Accountability</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Audit log</h1>
        <p className="mt-1 text-[13px] text-ink-muted">The 200 most recent staff actions across the newsroom.</p>
      </div>

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{formatDateTime(entry.createdAt)}</td>
                <td className="px-4 py-3 text-ink-muted">{entry.actorEmail ?? "System"}</td>
                <td className="px-4 py-3">
                  <span className="font-mono text-[12px] text-navy">{entry.action}</span>
                </td>
                <td className="px-4 py-3 text-ink-muted">
                  {entry.entityType}
                  {entry.entityId ? ` · ${entry.entityId}` : ""}
                </td>
                <td className="max-w-[360px] px-4 py-3 text-ink-muted">{entry.summary ?? "—"}</td>
              </tr>
            ))}
            {!entries.length && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-ink-muted">No audit entries recorded yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
