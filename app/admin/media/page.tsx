import { deleteMediaAction, promoteMediaAction, updateMediaAction, uploadMediaAction } from "@/app/actions/media";
import { requireUser } from "@/lib/auth/session";
import { mediaUrl } from "@/lib/content/media-url";
import { getRepository } from "@/lib/data";
import { MEDIA_RIGHTS } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

const MESSAGES: Record<string, string> = {
  upload: "Image stored privately and recorded. Promote it when it is ready for publication.",
  details: "Media details saved.",
  promoted: "Approved derivatives copied to the public bucket.",
  deleted: "Image removed.",
};

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; page?: string; q?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const repo = await getRepository();
  const result = await repo.listMedia({
    q: params.q,
    page: Number(params.page ?? 1) || 1,
    perPage: 24,
  });

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Assets</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Media library</h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-6 text-ink-muted">
          Originals and derivatives are stored privately. Publishing copies approved derivatives to the public
          bucket; originals are never copied. Rights must be recorded before an image can be promoted.
        </p>
      </div>

      {params.saved && MESSAGES[params.saved] && (
        <p className="border border-green-300 bg-green-50 px-3 py-2 text-[13px] text-green-900">{MESSAGES[params.saved]}</p>
      )}
      {params.error && (
        <p className="border border-red-300 bg-red-50 px-3 py-2 text-[13px] text-red-800">{params.error}</p>
      )}

      <details className="border border-rule bg-white">
        <summary className="cursor-pointer px-4 py-3 text-[13px] font-semibold text-navy">Upload a photograph</summary>
        <form action={uploadMediaAction} className="grid gap-3 border-t border-rule p-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Image file</span>
            <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/avif" required className="mt-1 block w-full text-[12px]" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Alternative text</span>
            <input name="altText" required className="input" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Caption</span>
            <input name="caption" className="input" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Photographer credit</span>
            <input name="credit" className="input" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Credit URL</span>
            <input name="creditUrl" className="input" />
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Rights</span>
            <select name="rights" className="select" defaultValue="unknown">
              {MEDIA_RIGHTS.map((right) => (
                <option key={right.value} value={right.value}>
                  {right.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Rights note</span>
            <input name="rightsNote" className="input" />
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className="btn btn-primary">
              Upload
            </button>
          </div>
        </form>
      </details>

      <form action="/admin/media" method="get" className="flex flex-wrap gap-2">
        <input name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search by alt text or caption" className="input max-w-xs" />
        <button type="submit" className="btn btn-ghost">Search</button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {result.items.map((asset) => {
          const thumb = mediaUrl(asset, "thumb");
          return (
            <article key={asset.id} className="border border-rule bg-white">
              {thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={thumb} alt={asset.altText} className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center text-[12px] text-ink-faint">No preview</div>
              )}
              <div className="space-y-2 p-3">
                <p className="text-[12px] font-semibold text-navy">{asset.altText}</p>
                <p className="text-[11px] text-ink-faint">
                  {asset.width}×{asset.height} · {Math.round(asset.bytes / 1024)} KB · {asset.rights} ·{" "}
                  {asset.isPublic ? "public" : "private"}
                </p>
                <p className="text-[11px] text-ink-faint">{formatDateTime(asset.createdAt)}</p>

                <details>
                  <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.08em] text-orange-ink">
                    Caption and rights
                  </summary>
                  <form action={updateMediaAction} className="mt-2 space-y-2">
                    <input type="hidden" name="id" value={asset.id} />
                    <input name="altText" defaultValue={asset.altText} className="input" required />
                    <input name="caption" defaultValue={asset.caption ?? ""} placeholder="Caption" className="input" />
                    <input name="credit" defaultValue={asset.credit ?? ""} placeholder="Credit" className="input" />
                    <input name="creditUrl" defaultValue={asset.creditUrl ?? ""} placeholder="Credit URL" className="input" />
                    <input name="sourceUrl" defaultValue={asset.sourceUrl ?? ""} placeholder="Source URL" className="input" />
                    <select name="rights" defaultValue={asset.rights} className="select">
                      {MEDIA_RIGHTS.map((right) => (
                        <option key={right.value} value={right.value}>
                          {right.label}
                        </option>
                      ))}
                    </select>
                    <input name="rightsNote" defaultValue={asset.rightsNote ?? ""} placeholder="Rights note" className="input" />
                    <input type="date" name="eventDate" defaultValue={asset.eventDate ?? ""} className="input" />
                    <button type="submit" className="btn btn-ghost">Save details</button>
                  </form>

                  <div className="mt-3 flex flex-wrap gap-3 border-t border-rule pt-2">
                    {!asset.isPublic && (
                      <form action={promoteMediaAction}>
                        <input type="hidden" name="id" value={asset.id} />
                        <button type="submit" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-orange-ink">
                          Promote to public
                        </button>
                      </form>
                    )}
                    <form action={deleteMediaAction}>
                      <input type="hidden" name="id" value={asset.id} />
                      <button type="submit" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-red-700">
                        Delete
                      </button>
                    </form>
                  </div>
                </details>
              </div>
            </article>
          );
        })}
        {!result.items.length && (
          <p className="text-[13px] text-ink-muted">No images match this search yet.</p>
        )}
      </div>

      {result.totalPages > 1 && (
        <nav className="flex gap-2 text-[12px]">
          {Array.from({ length: result.totalPages }, (_, index) => index + 1).map((page) => (
            <a
              key={page}
              href={`/admin/media?page=${page}${params.q ? `&q=${encodeURIComponent(params.q)}` : ""}`}
              className={page === result.page ? "font-semibold text-navy" : "text-ink-muted hover:text-navy"}
            >
              {page}
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
