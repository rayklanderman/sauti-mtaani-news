"use client";

import { mediaUrl } from "@/lib/content/media-url";
import type { MediaAsset } from "@/lib/types";

export function MediaPicker({
  assets,
  title,
  onSelect,
  onClose,
}: {
  assets: MediaAsset[];
  title: string;
  onSelect: (asset: MediaAsset) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy/60 p-4" role="dialog" aria-modal="true">
      <div className="mt-10 w-full max-w-4xl border border-rule bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-rule px-4 py-3">
          <h2 className="font-serif text-lg font-semibold text-navy">{title}</h2>
          <button type="button" onClick={onClose} className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-muted hover:text-navy">
            Close
          </button>
        </div>
        {assets.length === 0 ? (
          <p className="p-6 text-[13px] text-ink-muted">
            No media yet. Upload photographs in the <a className="underline" href="/admin/media">media library</a> first.
          </p>
        ) : (
          <ul className="grid max-h-[70vh] grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-4">
            {assets.map((asset) => {
              const thumb = mediaUrl(asset, "thumb");
              return (
                <li key={asset.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(asset)}
                    className="group block w-full border border-rule bg-cream p-1 text-left hover:border-orange"
                  >
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={thumb} alt={asset.altText} className="aspect-[4/3] w-full object-cover" />
                    ) : (
                      <span className="flex aspect-[4/3] items-center justify-center text-[11px] text-ink-faint">No preview</span>
                    )}
                    <span className="mt-1 block truncate px-1 pb-1 text-[11px] text-ink-muted">{asset.altText}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
