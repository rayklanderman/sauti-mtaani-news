import type { MediaAsset, MediaVariant } from "@/lib/types";

export type MediaVariantName = keyof MediaAsset["variants"];

export function mediaUrlFor(variant: MediaVariant | undefined, storagePath: string): string {
  if (variant?.publicUrl) return variant.publicUrl;
  const path = variant?.path ?? storagePath;
  return `/media/${path.replace(/^\/+/, "")}`;
}

export function mediaUrl(asset: MediaAsset | null | undefined, variant: MediaVariantName = "hero"): string | null {
  if (!asset) return null;
  return mediaUrlFor(asset.variants[variant], asset.storagePath);
}

export function mediaSrcSet(asset: MediaAsset | null | undefined): string | undefined {
  if (!asset) return undefined;
  const entries: string[] = [];
  const thumb = asset.variants.thumb;
  const medium = asset.variants.medium;
  const hero = asset.variants.hero;
  if (thumb) entries.push(`${mediaUrlFor(thumb, asset.storagePath)} ${thumb.width}w`);
  if (medium) entries.push(`${mediaUrlFor(medium, asset.storagePath)} ${medium.width}w`);
  if (hero) entries.push(`${mediaUrlFor(hero, asset.storagePath)} ${hero.width}w`);
  return entries.length > 1 ? entries.join(", ") : undefined;
}

/** The 1200x630 JPEG used for Open Graph, WhatsApp and Facebook previews. */
export function socialImageUrl(asset: MediaAsset | null | undefined): string | null {
  if (!asset) return null;
  return mediaUrl(asset, "og");
}

export function imageDimensions(asset: MediaAsset | null | undefined): { width: number; height: number } {
  if (!asset) return { width: 1200, height: 630 };
  return { width: asset.width, height: asset.height };
}
