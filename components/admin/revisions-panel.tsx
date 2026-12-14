import type { Revision } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export function RevisionsPanel({ revisions }: { revisions: Revision[] }) {
  if (!revisions.length) return null;

  return (
    <section className="border border-rule bg-white p-4">
      <h2 className="font-serif text-[18px] font-semibold text-navy">Revision history</h2>
      <p className="mt-1 text-[12px] text-ink-muted">
        Snapshots are written on every save. The live version is the current draft or published article.
      </p>
      <ol className="mt-3 divide-y divide-rule">
        {revisions.map((revision) => (
          <li key={revision.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-[12px]">
            <span>
              <span className="font-semibold text-navy">#{revision.revisionNo}</span>{" "}
              <span className="text-ink-body">{revision.snapshot.headline}</span>{" "}
              <span className="text-ink-faint">{revision.snapshot.status.replace("_", " ")}</span>
              {revision.note && <span className="text-ink-muted"> — {revision.note}</span>}
            </span>
            <span className="text-ink-faint">{formatDateTime(revision.createdAt)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
