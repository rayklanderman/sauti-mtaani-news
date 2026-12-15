import Link from "next/link";

import { getRepository } from "@/lib/data";
import { isClearedForPublication } from "@/lib/ai/editorial";
import { MEDIA_RIGHTS } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export default async function StudioMediaPage() {
  const repo = await getRepository();
  const { items, total } = await repo.listMedia({ perPage: 48 });
  const rightsLabel = (value: string) => MEDIA_RIGHTS.find((r) => r.value === value)?.label ?? value;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-[26px] font-semibold text-navy">Media</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-ink-muted">
            {total} newsroom photographs, processed through the existing Sharp pipeline into responsive
            derivatives. Only cleared rights can be published; unclear images stay private until an editor
            documents permission here or uploads an owned photograph.
          </p>
        </div>
        <Link href="/admin/media" className="btn btn-accent">Upload / manage in newsroom</Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((media) => (
          <figure key={media.id} className="border border-rule bg-white p-3">
            <div className="flex h-28 items-center justify-center overflow-hidden bg-cream">
              {media.variants.thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/media/${media.variants.thumb.path}`} alt={media.altText} className="h-full w-full object-cover" loading="lazy" />
              ) : (
                <span className="text-[11px] text-ink-faint">Private original</span>
              )}
            </div>
            <figcaption className="mt-2 text-[12px] leading-5">
              <span className="font-medium text-navy">{media.caption ?? media.altText}</span>
              <span className="block text-ink-faint">
                {media.credit ? `Photo: ${media.credit} · ` : ""}{rightsLabel(media.rights)} · {media.isPublic ? "public" : "private"} · {formatDateTime(media.createdAt)}
              </span>
              <span className={`mt-1 inline-block border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${isClearedForPublication(media) ? "border-emerald-700 text-emerald-800" : "border-red-700 text-red-800"}`}>
                {isClearedForPublication(media) ? "Cleared for publication" : "Not cleared"}
              </span>
            </figcaption>
          </figure>
        ))}
        {!items.length && <p className="text-[13px] text-ink-muted">No media yet. Upload photographs from the newsroom media library.</p>}
      </div>
    </div>
  );
}
